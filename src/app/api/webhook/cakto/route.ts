import { after } from 'next/server';
import { metaPurchase } from '@/lib/meta-purchase';
import { paymentOrigin } from '@/lib/attribution';
import { NextResponse } from 'next/server';
import { syncBusinessesPlan } from '@/lib/business-plan-sync';
import { sendWelcomeEmailOnce } from '@/lib/welcome-email';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { safeEqual } from '@/lib/safe-equal';
import { identity, recordFounder } from '@/lib/billing/founders';
import { customerOf, decide, resolvePlan, founderPlan } from '@/lib/billing/cakto';

export const maxDuration = 30;

/**
 * Compra sem conta correspondente: guarda como "pendente" para o cliente resgatar depois
 * (por código enviado ao e-mail da compra). Reembolso/cancelamento fecha a compra pendente.
 */
async function recordPendingPlan(db: Firestore, event: string, data: any, email: string): Promise<string | null> {
  const plan = resolvePlan(data);
  if (!plan) return null;
  const decision = decide(event, data, undefined);
  const col = db.collection('pending_plans');

  if (decision.action === 'activate') {
    const id = String(data.id || data.refId || '').replace(/\//g, '_');
    const ref = id ? col.doc(id) : col.doc();
    await ref.create({
      attribution: paymentOrigin(null, data),
      email, plan, productName: data.product?.name || null, orderId: data.id || null,
      status: 'open', createdAt: FieldValue.serverTimestamp(),
    }).catch((e: any) => { if (e?.code !== 6) throw e; }); // 6 = já existe (reenvio da Cakto)
    return 'pending_claim';
  }
  if (['refund', 'chargeback', 'subscription_canceled'].includes(event)) {
    const open = await col.where('email', '==', email).where('plan', '==', plan).where('status', '==', 'open').get();
    await Promise.all(open.docs.map((d) => d.ref.update({ status: 'canceled', canceledAt: FieldValue.serverTimestamp() })));
  }
  return null;
}


/**
 * Webhook da Cakto. É AQUI que o plano é ativado ou removido, no servidor.
 * A Cakto envia o segredo no corpo (campo "secret"); ele precisa bater com CAKTO_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  let payload: any;
  try { payload = await request.json(); }
  catch { return NextResponse.json({ error: 'invalid json' }, { status: 400 }); }

  const expected = process.env.CAKTO_WEBHOOK_SECRET?.trim();
  const received = typeof payload?.secret === 'string' ? payload.secret.trim() : undefined;
  if (!safeEqual(received, expected)) {
    // Motivo no log (nunca o valor dos segredos), para achar rápido o que está errado.
    const motivo = !expected ? 'CAKTO_WEBHOOK_SECRET não existe neste deploy'
      : !received ? 'a Cakto não enviou o campo "secret"'
      : `segredo diferente (Vercel tem ${expected.length} caracteres, a Cakto enviou ${received.length})`;
    console.error('[cakto] 401:', motivo);
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const event: string = payload.event || 'unknown_event';
  const data = payload.data || {};
  const { email, uid } = customerOf(data);
  const db = adminDb();

  const special = founderPlan(data);
  const terminal = ['refund', 'chargeback', 'subscription_canceled'].includes(event);
  let founderResult: string | null = null;
  let outcome = 'ignored';
  let reason: string | null = null;
  let attribution = paymentOrigin(null, data);
  let matchedUid: string | null = null;

  try {
    // 1) Acha o usuário: pelo ID enviado no checkout (se existir) ou pelo e-mail da compra.
    let userRef = uid ? db.doc(`users/${uid}`) : null;
    if (userRef && !(await userRef.get()).exists) userRef = null;
    if (!userRef && email) {
      for (const candidate of [...new Set([email.toLowerCase(), email])]) {
        const q = await db.collection('users').where('email', '==', candidate).limit(2).get();
        if (q.size === 1) { userRef = q.docs[0].ref; break; }
        if (q.size > 1) { reason = 'email_duplicado'; break; }
      }
    }

    if (!userRef && email && !reason) {
      // E-mail de cobrança vinculado por um resgate anterior.
      const q = await db.collection('users').where('billingEmail', '==', email.toLowerCase()).limit(2).get();
      if (q.size === 1) userRef = q.docs[0].ref;
      else if (q.size > 1) reason = 'email_duplicado';
    }

    const sale = special && {
      who: identity(userRef?.id || null, email), plan: special, event,
      order: String(data.id || data.refId || ''), subscription: String(data.subscription?.id || ''),
    };
    if (!userRef) {
      outcome = 'unmatched';
      reason = reason || 'usuario_nao_encontrado';
      if (reason === 'usuario_nao_encontrado' && email) {
        if (sale && (decide(event, data, undefined).action === 'activate' || terminal)) {
          founderResult = await db.runTransaction(tx => recordFounder(tx, db, sale));
        }
        const pendingOutcome = founderResult === 'closed' ? null : await recordPendingPlan(db, event, data, email.toLowerCase());
        if (pendingOutcome) outcome = pendingOutcome;
      }
    } else {
      matchedUid = userRef.id;
      const profile = (await userRef.get()).data();
      const current = profile?.membershipStatus as string | undefined;
      attribution = paymentOrigin(profile?.paymentAttribution ?? profile?.attribution, data);
      const decision = decide(event, data, current);

      if (decision.action === 'activate') {
        const update: Record<string, unknown> = {
          membershipStatus: decision.plan,
          ...(attribution && { paymentAttribution: attribution }),
          planUpdatedAt: FieldValue.serverTimestamp(),
        };
        // Início do plano atual (base da garantia de 7 dias). Renovação do mesmo plano não reinicia.
        if (current !== decision.plan) update.planActivatedAt = FieldValue.serverTimestamp();
        if (data.subscription?.id) update.caktoSubscriptionId = data.subscription.id;
        // Próxima cobrança (base dos avisos de renovação): data informada pela Cakto ou, na falta dela, hoje + período.
        const sub = data.subscription || {};
        const next = sub.next_payment_date ? new Date(sub.next_payment_date) : null;
        const period = Number(sub.recurrence_period);
        if (next && !isNaN(next.getTime()) && next.getTime() > Date.now()) update.planRenewsAt = Timestamp.fromDate(next);
        else if (period > 0) update.planRenewsAt = Timestamp.fromMillis(Date.now() + period * 86400000);
        else update.planRenewsAt = FieldValue.delete();
        if (sale) {
          const account = userRef;
          founderResult = await db.runTransaction(async tx => {
            const result = await recordFounder(tx, db, sale);
            if (result !== 'closed' && result !== 'duplicate') tx.update(account, update);
            return result;
          });
        } else await userRef.update(update);
        if (founderResult === 'duplicate' && current === decision.plan) {
          await syncBusinessesPlan(userRef.id);
          await sendWelcomeEmailOnce(userRef, decision.plan);
        }
        if (founderResult === 'closed' || founderResult === 'duplicate') {
          return NextResponse.json({ received: true, outcome: founderResult });
        }
        await syncBusinessesPlan(userRef.id);
        outcome = 'activated';
        const accountId = userRef.id;
        after(() => metaPurchase(db, accountId, profile?.email, event, data)
          .catch(() => console.error('[meta] Falha ao enviar Purchase')));
        await sendWelcomeEmailOnce(userRef, decision.plan);
        reason = decision.plan;
      } else if (decision.action === 'deactivate') {
        const account = userRef;
        const changed = await db.runTransaction(async tx => {
          const latest = await tx.get(account);
          if (sale) await recordFounder(tx, db, sale);
          const subscription = latest.get('caktoSubscriptionId');
          if (latest.get('membershipStatus') !== decision.plan ||
              (subscription && data.subscription?.id && String(subscription) !== String(data.subscription.id))) return false;
          tx.update(account, { membershipStatus: 'expired', planUpdatedAt: FieldValue.serverTimestamp(), planRenewsAt: FieldValue.delete() });
          return true;
        });
        if (!changed) return NextResponse.json({received:true, outcome:'assinatura_diferente'});
        await syncBusinessesPlan(userRef.id);
        if (event === 'refund' || event === 'chargeback') {
          const open = await db.collection('refund_requests').where('uid', '==', userRef.id).where('status', '==', 'pending').get();
          await Promise.all(open.docs.map((d) => d.ref.update({ status: 'refunded', resolvedAt: FieldValue.serverTimestamp() })));
        }
        outcome = 'deactivated';
        reason = decision.plan;
      } else {
        if (sale && terminal) await db.runTransaction(tx => recordFounder(tx, db, sale));
        reason = decision.reason;
      }
    }
  } catch (err) {
    console.error('[cakto] erro ao processar:', (err as Error).message);
    // 500 faz a Cakto tentar de novo mais tarde.
    return NextResponse.json({ error: 'processing failed' }, { status: 500 });
  }

  if (founderResult === 'review') console.error('[cakto] revisar pagamento promocional fora do limite ou campanha inativa', data.id);
  // Registro para o painel admin (sem o segredo).
  const { secret: _secret, ...safePayload } = payload;
  await db.collection('payment_events').add({
    externalId: matchedUid || uid || 'unknown',
    customerEmail: email || 'unknown@email.com',
    status: data.status || event,
    productName: data.product?.name || 'Plano Proova',
    eventType: event,
    outcome,
    reason,
    founderResult,
    attribution,
    payload: safePayload,
    createdAt: FieldValue.serverTimestamp(),
  }).catch((e: Error) => console.error('[cakto] falha ao registrar evento:', e.message));

  console.log('[cakto]', event, outcome, reason, matchedUid);
  return NextResponse.json({ received: true, outcome }, { status: 200 });
}
