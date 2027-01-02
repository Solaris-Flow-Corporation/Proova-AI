import { queueGoogle, runGoogle } from '@/lib/google-purchase';
import { paymentDate } from '@/lib/billing/renewal';
import { queueSwitch, runSwitch } from '@/lib/billing/switches';
import { after } from 'next/server';
import { metaPurchase } from '@/lib/meta-purchase';
import { paymentOrigin } from '@/lib/attribution';
import { NextResponse } from 'next/server';
import { syncBusinessesPlan } from '@/lib/business-plan-sync';
import { sendWelcomeEmailOnce } from '@/lib/welcome-email';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { safeEqual } from '@/lib/safe-equal';
import { priceAlert } from '@/lib/billing/founder-price';
import { identity, recordFounder, ledgerPath, readLedger, closedRef, key } from '@/lib/billing/founders';
import { customerOf, decidePlan, resolvePlan, founderPlan } from '@/lib/billing/cakto';

export const maxDuration = 30;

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

  let subscription = String(data.subscription?.id || '').trim();
  const order = String(data.id || data.refId || '').trim();
  const blockedResults = ['closed', 'duplicate', 'mismatch', 'missing_id'];
  const special = founderPlan(data);
  let alert: ReturnType<typeof priceAlert> = null;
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

    if (terminal && !subscription && order) {
      const book = readLedger((await db.doc(ledgerPath).get()).data());
      subscription = book.members.find(m => m.order === order)?.subscription || '';
      if (!subscription) {
        const receipt = await db.doc(ledgerPath).collection('orders').doc(key(order)).get();
        subscription = String(receipt.get('subscription') || '');
      }
    }
    // A assinatura identifica a conta mesmo quando a Cakto omite a oferta ou o e-mail.
    if (subscription && (terminal || event === 'subscription_renewed' || event === 'purchase_approved')) {
      const matches = await db.collection('users').where('caktoSubscriptionId', '==', subscription).limit(2).get();
      if (matches.size === 1) {
        if (event === 'purchase_approved' && userRef && userRef.id !== matches.docs[0].id) {
          return NextResponse.json({received:true, outcome:'assinatura_divergente'});
        }
        userRef = matches.docs[0].ref;
      }
      if (matches.size > 1) return NextResponse.json({ received:true, outcome:'assinatura_duplicada' });
    }
    const profile = userRef ? (await userRef.get()).data() : undefined;
    const current = profile?.membershipStatus as string | undefined;
    let plan = resolvePlan(data);
    if (!plan && subscription && (terminal || event === 'subscription_renewed')) {
      if (String(profile?.caktoSubscriptionId) === subscription &&
          (current === 'starter' || current === 'gold' || current === 'enterprise')) plan = current;
      else plan = readLedger((await db.doc(ledgerPath).get()).data()).members.find(m => m.subscription === subscription)?.plan ?? null;
    }
    // Um cancelamento pode chegar antes da aprovação, sem dados do produto.
    if (terminal && !plan && subscription) {
      await db.runTransaction(async tx => {
        const ref = db.doc(ledgerPath);
        const book = readLedger((await tx.get(ref)).data());
        const member = book.members.find(m => m.subscription === subscription);
        if (member) {
          member.active = false;
          tx.set(ref, book);
        }
        tx.set(closedRef(db, 'sub:' + subscription), {event});
      });
    }
    const sale = plan && { who: identity(userRef?.id || null, email), plan, event, order, subscription };
    const decision = decidePlan(event, data, current, plan);
    if (special && decision.action === 'activate') alert = priceAlert(data, special);
    if (decision.action === 'activate' && (!order || order.includes('/') || !subscription)) {
      outcome = 'manual_review';
      reason = 'missing_id';
    } else if (!userRef) {
      outcome = 'unmatched';
      reason = reason || 'usuario_nao_encontrado';
      if (reason === 'usuario_nao_encontrado' && (email || terminal)) {
        if (sale && (decision.action === 'activate' || terminal)) {
          const result = await db.runTransaction(async tx => {
            const pending = db.collection('pending_plans');
            const open = terminal && subscription
              ? await tx.get(pending.where('subscription', '==', subscription).where('status', '==', 'open'))
              : null;
            const payment = await recordFounder(tx, db, sale, {promotional: !!special});
            if (terminal) {
              open?.docs.forEach(d => tx.update(d.ref, {status:'canceled', canceledAt:FieldValue.serverTimestamp()}));
            } else if (email && typeof payment === 'string' && !blockedResults.includes(payment)) {
              // A reserva do pedido e o resgate pendente precisam sobreviver juntos a reenvios.
              tx.create(pending.doc(order), {
                attribution: paymentOrigin(null, data), event, email: email.toLowerCase(), plan:sale.plan,
                subscription, productName:data.product?.name || null, orderId:order, paymentStatus:'paid',
                amount:data.amount ?? null, recurrence:data.recurrence ?? null,
                paidAt:paymentDate(data.paidAt), nextPaymentAt:paymentDate(data.subscription?.next_payment_date),
                status:'open', createdAt:FieldValue.serverTimestamp(),
              });
            }
            return payment;
          });
          founderResult = typeof result === 'string' ? result : result.result;
          if (typeof result !== 'string') alert = priceAlert(data, sale.plan, result.priceCents);
          else if (email && !terminal && !blockedResults.includes(result)) outcome = 'pending_claim';
        }
      }
    } else {
      matchedUid = userRef.id;
      attribution = paymentOrigin(profile?.paymentAttribution ?? profile?.attribution, data);

      if (decision.action === 'activate' && sale) {
        const update: Record<string, unknown> = {
          membershipStatus: decision.plan,
          ...(attribution && { paymentAttribution: attribution }),
          planUpdatedAt: FieldValue.serverTimestamp(),
        };
        if (subscription) update.caktoSubscriptionId = subscription;
        const next = paymentDate(data.subscription?.next_payment_date);
        const paidAt = paymentDate(data.paidAt);
        update.planPaidAt = paidAt ? Timestamp.fromMillis(paidAt) : FieldValue.delete();
        update.planRenewsAt = next ? Timestamp.fromMillis(next) : FieldValue.delete();
        const account = userRef;
        const result = await db.runTransaction(async tx => {
          const latest = await tx.get(account);
          const binding = {plan: String(latest.get('membershipStatus')), subscription: String(latest.get('caktoSubscriptionId') || '')};
          if (binding.plan === decision.plan && binding.subscription && binding.subscription !== subscription && event === 'purchase_approved') {
            return {payment:'manual_review', blocked:true};
          }
          const previousPaidAt = latest.get('planPaidAt')?.toMillis?.();
          if (paidAt && previousPaidAt && paidAt < previousPaidAt) {
            return {payment:'stale', blocked:true};
          }
          const recorded = await recordFounder(tx, db, sale, {promotional: !!special, current: binding});
          const payment = typeof recorded === 'string' ? recorded : recorded.result;
          const blocked = blockedResults.includes(payment);
          if (!blocked) tx.update(account, {
            ...update,
            ...(binding.plan !== decision.plan && {planActivatedAt: FieldValue.serverTimestamp()}),
          });
          const switchId = blocked ? undefined : queueSwitch(tx, db, event, {
            uid:account.id, previous:binding.subscription, previousPlan:binding.plan,
            previousEmails:[latest.get('email') || '', latest.get('billingEmail') || ''],
            email:[latest.get('email'), latest.get('billingEmail')].some(value =>
              value && String(value).trim().toLowerCase() === email?.toLowerCase()) ? email || '' : '',
            order, subscription, plan:decision.plan,
          });
          const googleId = blocked || payment === 'renewed' ? undefined : queueGoogle(tx, db, {
            uid: account.id, order, event, paidAt, amount: data.amount, recurrence: data.recurrence,
            existing: !!binding.subscription || !!previousPaidAt || !!latest.get('planActivatedAt'),
          });
          return {payment, blocked, switchId, googleId, expected: typeof recorded === 'string' ? undefined : recorded.priceCents};
        });
        const {switchId, googleId} = result;
        if (googleId) after(async () => {
          await runGoogle(db, googleId).catch(() => console.error('[google-ads] Falha na fila'));
        });
        if (switchId) after(async () => { await runSwitch(db, switchId); });
        founderResult = result.payment;
        if (founderResult === 'renewed') alert = priceAlert(data, decision.plan, result.expected);
        if (founderResult === 'duplicate' && event === 'purchase_approved' && current === decision.plan && profile?.caktoSubscriptionId === subscription) {
          await syncBusinessesPlan(userRef.id);
          await sendWelcomeEmailOnce(userRef, decision.plan);
        }
        if (result.blocked) {
          outcome = result.payment;
          reason = result.payment === 'manual_review' ? 'segunda_assinatura_mesmo_plano' : decision.plan;
        } else {
          await syncBusinessesPlan(userRef.id);
          outcome = 'activated';
          const accountId = userRef.id;
          after(() => metaPurchase(db, accountId, profile?.email, event, data)
            .catch(() => console.error('[meta] Falha ao enviar Purchase')));
          await sendWelcomeEmailOnce(userRef, decision.plan);
          reason = decision.plan;
        }
      } else if (decision.action === 'deactivate') {
        const account = userRef;
        const changed = await db.runTransaction(async tx => {
          const latest = await tx.get(account);
          const currentId = String(latest.get('caktoSubscriptionId') || '');
          if (currentId === subscription && latest.get('membershipStatus') !== decision.plan) return false;
          if (sale) await recordFounder(tx, db, sale, {promotional: !!special});
          if (latest.get('membershipStatus') !== decision.plan ||
              (currentId && currentId !== subscription)) return false;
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
        if (sale && terminal && (!subscription || String(profile?.caktoSubscriptionId) !== subscription)) {
          await db.runTransaction(tx => recordFounder(tx, db, sale, {promotional: !!special}));
        }
        reason = decision.action === 'ignore' ? decision.reason : 'produto_desconhecido';
      }
    }
  } catch (err) {
    console.error('[cakto] erro ao processar:', (err as Error).message);
    // 500 faz a Cakto tentar de novo mais tarde.
    return NextResponse.json({ error: 'processing failed' }, { status: 500 });
  }

  if (alert) console.warn('[cakto] conferir valor de fundador', data.id, alert);
  if (founderResult === 'review') console.error('[cakto] revisar pagamento promocional fora do limite ou campanha inativa', data.id);
  // Registro para o painel admin (sem o segredo).
  const { secret: _secret, ...safePayload } = payload;
  await db.collection('payment_events').add({
    externalId: matchedUid || uid || 'unknown',
    customerEmail: email || 'unknown@email.com',
    status: outcome === 'manual_review' ? 'Revisão necessária' : data.status || event,
    productName: data.product?.name || 'Plano Proova',
    eventType: event,
    orderId: order,
    outcome,
    reason,
    founderResult,
    ...(alert && {priceAlert: alert}),
    attribution,
    payload: safePayload,
    createdAt: FieldValue.serverTimestamp(),
  }).catch((e: Error) => console.error('[cakto] falha ao registrar evento:', e.message));

  console.log('[cakto]', event, outcome, reason, matchedUid);
  return NextResponse.json({ received: true, outcome }, { status: 200 });
}
