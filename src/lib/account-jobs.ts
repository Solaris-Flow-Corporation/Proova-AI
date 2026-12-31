import { randomUUID } from 'node:crypto';
import { FieldPath, FieldValue, type Firestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { isAccessLocked } from './trial';
import { scheduleCompany } from './reviews/queue';
import { planFieldsFor } from './business-plan-sync';

type Job = 'renewals' | 'pay_nudges' | 'trial_expiry' | 'review_reminders';

// Um executor por tarefa. A reserva sobrevive ao limite de 60 s da rota e expira após uma interrupção.
export async function scanAccounts(
  db: Firestore,
  job: Job,
  statuses: string[],
  deadline: number,
  visit: (account: QueryDocumentSnapshot) => Promise<void>,
  concurrency = 1,
) {
  const progress = db.doc('cron_progress/' + job);
  const owner = randomUUID();
  const stats = { checked: 0, errors: 0, complete: false, busy: false };
  if (Date.now() >= deadline) return stats;
  const lease = await db.runTransaction(async (tx) => {
    const state = (await tx.get(progress)).data();
    if (state && state.until > Date.now()) return null;
    tx.set(progress, { owner, until: Math.max(deadline, Date.now() + 90000) }, { merge: true });
    return { after: state?.after || '' };
  });
  if (!lease) return { ...stats, busy: true };

  const checkpoint = async (release: boolean) =>
    db.runTransaction(async (tx) => {
      if ((await tx.get(progress)).get('owner') !== owner) return false;
      tx.update(progress, {
        after: lease.after,
        updatedAt: FieldValue.serverTimestamp(),
        ...(release ? { owner: FieldValue.delete(), until: 0 } : {}),
      });
      return true;
    });

  try {
    const base = db
      .collection('users')
      .where('membershipStatus', 'in', statuses)
      .orderBy(FieldPath.documentId())
      .limit(50);
    while (Date.now() < deadline) {
      const page = await (lease.after ? base.startAfter(lease.after) : base).get();
      for (let i = 0; i < page.size; i += concurrency) {
        if (Date.now() >= deadline) return stats;
        const group = page.docs.slice(i, i + concurrency);
        await Promise.all(
          group.map(async (doc) => {
            try {
              await visit(doc);
            } catch (error) {
              stats.errors++;
              console.error('[account-job]', job, (error as Error).message);
            }
          }),
        );
        stats.checked += group.length;
        lease.after = group[group.length - 1].id;
      }
      if (page.size < 50) {
        lease.after = '';
        stats.complete = true;
        break;
      }
      if (!(await checkpoint(false))) break;
    }
    return stats;
  } finally {
    await checkpoint(true);
  }
}

// Confere o plano atual sob transação para não sobrescrever um pagamento após a leitura do cron.
export async function expireTrial(db: Firestore, uid: string) {
  return db.runTransaction(async (tx) => {
    const ref = db.collection('users').doc(uid);
    const user = (await tx.get(ref)).data();
    if (!user) return { status: 'none', changed: false };
    if (user.membershipStatus !== 'trial')
      return { status: String(user.membershipStatus || 'base'), changed: false };
    if (user.trialEndsAt?.toMillis?.() > Date.now()) return { status: 'trial', changed: false };
    const companies = await tx.get(db.collection('businesses').where('ownerUid', '==', uid));
    const fields = planFieldsFor({ ...user, membershipStatus: 'expired' });
    tx.update(ref, { membershipStatus: 'expired', planUpdatedAt: FieldValue.serverTimestamp() });
    for (const company of companies.docs) {
      tx.update(company.ref, { ...fields });
      scheduleCompany(tx, db, company.id, { ...company.data(), ...fields });
    }
    return { status: 'expired', changed: true };
  });
}

export async function expireDueTrials(db: Firestore, deadline: number) {
  let expired = 0;
  const stats = await scanAccounts(
    db,
    'trial_expiry',
    ['trial'],
    deadline,
    async (doc) => {
      if (doc.data().trialEndsAt?.toMillis?.() > Date.now()) return;
      if ((await expireTrial(db, doc.id)).changed) expired++;
    },
    5,
  );
  return { ...stats, expired };
}

export async function reviewReminders(
  db: Firestore,
  deadline: number,
  deliver: (uid: string) => Promise<number>,
  now = Date.now(),
) {
  const day = new Date(now - 3 * 3600000).toISOString().slice(0, 10);
  return scanAccounts(
    db,
    'review_reminders',
    ['gold', 'enterprise', 'trial'],
    deadline,
    async (d) => {
      const u = d.data();
      if (
        u.reminderPush === false ||
        !u.activeBusinessId ||
        u.lastReviewReminderDay === day ||
        isAccessLocked(u, now)
      )
        return;
      if ((await deliver(d.id)) > 0) await d.ref.update({ lastReviewReminderDay: day });
    },
    10,
  );
}
