import { queueGoogle, runGoogle } from '@/lib/google-purchase';
import { queueSwitch, runSwitch } from '@/lib/billing/switches';
import { closedRef, identity, ledgerPath, readLedger, retirePrevious } from '@/lib/billing/founders';
import { isPaid, type Plan } from '@/lib/billing/cakto';
import { paymentOrigin } from '@/lib/attribution';
import { after, NextResponse } from 'next/server';
import { syncBusinessesPlan } from '@/lib/business-plan-sync';
import { sendWelcomeEmailOnce } from '@/lib/welcome-email';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { codeMatches, MAX_ATTEMPTS } from '@/lib/billing/claim';

/** Passo 2 do resgate: confirma o código e ativa o plano na conta logada. */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const code = String((await req.json().catch(() => ({})))?.code || '').trim();
  if (!/^\d{6}$/.test(code)) return NextResponse.json({ error: 'codigo_invalido' }, { status: 400 });

  const db = adminDb();
  const claimRef = db.doc(`claim_codes/${uid}`);
  const userRef = db.doc(`users/${uid}`);

  type Result = {
    switchId?: string;
    googleId?: string;
    status: number;
    body: Record<string, unknown>;
    order?: string;
    attribution?: ReturnType<typeof paymentOrigin>;
  };
  const result: Result = await db.runTransaction(async (tx): Promise<Result> => {
    const claim = (await tx.get(claimRef)).data();
    if (!claim?.codeHash || !claim.email || (claim.expiresAt?.toMillis?.() ?? 0) < Date.now()) {
      return { status: 400, body: { error: 'codigo_expirado' } };
    }
    if ((claim.attempts || 0) >= MAX_ATTEMPTS) return { status: 429, body: { error: 'tentativas' } };

    if (!codeMatches(claim.codeHash, uid, claim.email, code)) {
      tx.update(claimRef, { attempts: (claim.attempts || 0) + 1 });
      return { status: 400, body: { error: 'codigo_invalido' } };
    }

    const open = await tx.get(
      db.collection('pending_plans').where('email', '==', claim.email).where('status', '==', 'open').limit(2),
    );
    if (open.empty) return { status: 404, body: { error: 'sem_compra' } };

    const review = (reason: string): Result => {
      tx.set(db.collection('payment_events').doc(), {
        eventType: 'claim_review',
        externalId: uid,
        customerEmail: claim.email,
        outcome: 'manual_review',
        status: 'Revisão necessária',
        reason,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.delete(claimRef);
      return { status: 409, body: { error: 'revisao_necessaria' } };
    };
    if (open.size !== 1) return review('multiplos_pedidos');
    const pending = open.docs[0];
    const { orderId: order, subscription, event, paidAt, nextPaymentAt } = pending.data();
    const plan = pending.get('plan') as Plan;
    if (claim.pendingId === undefined) return { status: 400, body: { error: 'codigo_expirado' } };
    if (
      !order ||
      order !== pending.id ||
      order !== claim.pendingId ||
      !subscription ||
      subscription !== claim.subscription ||
      !['starter', 'gold', 'enterprise'].includes(plan) ||
      !isPaid(pending.get('paymentStatus')) ||
      !['purchase_approved', 'subscription_renewed'].includes(event)
    )
      return review('pedido_nao_confirmado');

    const [account, stop, orderStop, ledger] = await tx.getAll(
      userRef,
      closedRef(db, 'sub:' + subscription),
      closedRef(db, 'order:' + order),
      db.doc(ledgerPath),
    );
    if (stop.exists || orderStop.exists) return { status: 409, body: { error: 'assinatura_encerrada' } };
    const owners = await tx.get(
      db.collection('users').where('caktoSubscriptionId', '==', subscription).limit(2),
    );
    if (!account.exists || owners.docs.some((d) => d.id !== uid)) return review('vinculo_divergente');
    const profile = account.data()!;
    const current = String(profile.membershipStatus || 'base');
    const previous = String(profile.caktoSubscriptionId || '');
    const rank: Record<string, number> = { starter: 1, gold: 2, enterprise: 3, pro: 3 };
    if (
      rank[current] &&
      (rank[current] >= rank[plan] || !previous || previous === subscription || event !== 'purchase_approved')
    )
      return review('assinatura_ativa');
    if (paidAt && profile.planPaidAt?.toMillis?.() > paidAt) return review('pedido_anterior');
    if (nextPaymentAt && nextPaymentAt <= Date.now()) return review('ciclo_vencido');
    const attribution = paymentOrigin(
      profile.paymentAttribution ?? profile.attribution ?? pending.get('attribution'),
      {},
    );
    retirePrevious(
      tx,
      db,
      readLedger(ledger.data()),
      identity(uid, profile.email),
      previous,
      subscription,
      plan,
    );
    const switchId = queueSwitch(tx, db, event, {
      uid,
      previous,
      previousPlan: current,
      previousEmails: [profile.email || '', profile.billingEmail || ''],
      email: claim.email,
      subscription,
      plan,
      order,
    });
    const update = {
      membershipStatus: plan,
      caktoSubscriptionId: subscription,
      planPaidAt: paidAt ? Timestamp.fromMillis(paidAt) : pending.get('createdAt'),
      planRenewsAt: nextPaymentAt ? Timestamp.fromMillis(nextPaymentAt) : FieldValue.delete(),
      ...(attribution && { paymentAttribution: attribution }),
      planUpdatedAt: FieldValue.serverTimestamp(),
      ...(plan !== current ? { planActivatedAt: FieldValue.serverTimestamp() } : {}),
      billingEmail: claim.email, // renovações/cancelamentos futuros desse e-mail chegam nesta conta
    };
    tx.update(userRef, update);
    tx.update(pending.ref, { status: 'claimed', claimedBy: uid, claimedAt: FieldValue.serverTimestamp() });
    tx.delete(claimRef);
    const googleId = queueGoogle(tx, db, {
      uid, order, event, paidAt: paidAt ?? pending.get('createdAt')?.toMillis() ?? null,
      amount: pending.get('amount'), recurrence: pending.get('recurrence'),
      existing: !!previous || !!profile.planPaidAt || !!profile.planActivatedAt,
    });
    return { googleId, switchId, status: 200, body: { ok: true, plan }, order, attribution };
  });

  const { switchId, googleId } = result;
  if (googleId) after(async () => {
    await runGoogle(db, googleId).catch(() => console.error('[google-ads] Falha na fila'));
  });
  if (switchId)
    after(async () => {
      await runSwitch(db, switchId);
    });

  // Boas-vindas (uma vez): a compra foi resgatada e o plano ativou.
  if (result.status === 200) await syncBusinessesPlan(uid);
  if (result.status === 200) await sendWelcomeEmailOnce(db.doc(`users/${uid}`), (result.body as any).plan);

  // Atualiza o histórico de pagamentos (admin): "Aguardando resgate" passa a "Resgatado".
  if (result.status === 200 && result.order) {
    try {
      const orderId = result.order;
      const events = await db.collection('payment_events').where('orderId', '==', orderId).get();
      await Promise.all(
        events.docs
          .filter((d) => d.data().outcome === 'pending_claim' && isPaid(d.get('status')))
          .map((d) =>
            d.ref.update({
              outcome: 'claimed',
              reason: 'resgatado',
              externalId: uid,
              attribution:
                result.attribution ?? paymentOrigin(d.data().attribution, d.data().payload?.data ?? {}),
            }),
          ),
      );
    } catch (e) {
      console.error('[claim] não atualizou o histórico:', (e as Error).message);
    }
  }

  return NextResponse.json(result.body, { status: result.status });
}
