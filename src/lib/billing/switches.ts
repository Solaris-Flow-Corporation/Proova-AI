import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { closedRef, key } from './founders';
import { cancelPrevious, type SwitchJob } from './cakto-cancel';

export const enabled = () =>
  process.env.VERCEL_ENV === 'production' && process.env.CAKTO_AUTO_CANCEL_PREVIOUS === 'true';
const collection = 'cakto_switches';

export function queueSwitch(tx: Transaction, db: Firestore, event: string, job: SwitchJob) {
  if (
    !enabled() ||
    event !== 'purchase_approved' ||
    !['starter', 'gold', 'enterprise', 'pro'].includes(job.previousPlan)
  )
    return;
  if (job.previousPlan === 'pro') job.previousPlan = 'enterprise';
  if (job.previousPlan === job.plan || (job.previous && job.previous === job.subscription)) return;
  const id = key(JSON.stringify([job.uid, job.previous, job.subscription, job.order]));
  tx.create(db.collection(collection).doc(id), {
    ...job,
    previousEmails: job.previousEmails.map((s) => s.trim().toLowerCase()).filter(Boolean),
    email: job.email.trim().toLowerCase(),
    attempts: 0,
    state: 'pending',
    dueAt: Timestamp.now(),
  });
  return id;
}

export async function runSwitch(db: Firestore, id: string) {
  if (!enabled()) return;
  const ref = db.collection(collection).doc(id);
  const job = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data?.dueAt || data.dueAt.toMillis() > Date.now()) return;
    const attempts = data.attempts + 1;
    tx.update(ref, { attempts, dueAt: Timestamp.fromMillis(Date.now() + 120000) });
    return { ...data, attempts } as SwitchJob & { attempts: number; sentAt?: Timestamp };
  });
  if (!job) return;
  const reserve = () =>
    db.runTransaction(async (tx) => {
      const [task, user, old, current] = await tx.getAll(
        ref,
        db.collection('users').doc(job.uid),
        closedRef(db, 'sub:' + job.previous),
        closedRef(db, 'sub:' + job.subscription),
      );
      if (
        !enabled() ||
        task.get('attempts') !== job.attempts ||
        task.get('sentAt') ||
        user.get('caktoSubscriptionId') !== job.subscription ||
        user.get('membershipStatus') !== job.plan ||
        old.get('event') !== 'replaced' ||
        current.exists
      )
        return false;
      tx.update(ref, { sentAt: FieldValue.serverTimestamp() });
      return true;
    });
  let reason: string;
  try {
    reason = await cancelPrevious(job, !!job.sentAt, reserve);
  } catch (err) {
    reason = err instanceof Error && /^cakto_http_\d{3}$/.test(err.message) ? err.message : 'api_unavailable';
  }
  const retry = job.attempts < 3 && /^(unconfirmed|not_confirmed|api_unavailable|cakto_http_)/.test(reason);
  const state = reason === 'done' ? 'done' : retry ? 'pending' : 'review';
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).get('attempts') !== job.attempts) return;
    tx.update(ref, {
      state,
      reason,
      updatedAt: FieldValue.serverTimestamp(),
      dueAt: retry ? Timestamp.fromMillis(Date.now() + 300000) : FieldValue.delete(),
    });
    if (state === 'review')
      tx.set(db.collection('payment_events').doc('switch_' + id), {
        eventType: 'cakto_switch_review',
        externalId: job.uid,
        outcome: 'manual_review',
        reason,
        switchId: id,
        createdAt: FieldValue.serverTimestamp(),
      });
  });
  if (state === 'review') console.error('[cakto] Conferir assinatura anterior', id, reason);
  return state;
}

export async function retrySwitches(db: Firestore) {
  const due = await db.collection(collection).where('dueAt', '<=', Timestamp.now()).limit(5).get();
  return Promise.all(due.docs.map((doc) => runSwitch(db, doc.id)));
}
