import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { expireDueTrials, expireTrial, reviewReminders, scanAccounts } from '../src/lib/account-jobs';
import { runRenewalNotices } from '../src/lib/plan-renewal';
import { runPayNudges } from '../src/lib/pay-nudge';

const skip = !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '');
const deadline = () => Date.now() + 30000;
const days = (n: number) => new Date(Date.now() + n * 86400000);
function scenario(label: string, run: (db: Firestore) => Promise<void>) {
  test(label, { skip }, async () => {
    const projectId = 'demo-cron-' + Date.now();
    const app = initializeApp({ projectId }, projectId);
    try {
      await run(getFirestore(app));
    } finally {
      await deleteApp(app);
    }
  });
}

scenario('Lembrete alcança a conta 501, respeita falha e não envia duas etapas no mesmo dia', async (db) => {
  const batch = db.batch();
  for (let i = 0; i < 500; i++)
    batch.set(db.doc('users/a' + i), { membershipStatus: 'base', email: 'a@example.org', createdAt: days(-16) });
  await batch.commit();
  const ref = db.doc('users/z');
  await ref.set({ membershipStatus: 'base', email: 'z@example.org', createdAt: days(-4) });
  const calls: string[] = [];
  const first = await runPayNudges(deadline(), db, async (_, __, ___, key) => {
    calls.push(key);
    return false;
  });
  assert.equal(first.checked, 501);
  assert.equal(first.failed, 1);
  assert.equal((await ref.get()).get('payNudgeStage'), undefined);
  const send = async (_: string, __: string, ___: unknown, key: string) => {
    calls.push(key);
    return true;
  };
  assert.equal((await runPayNudges(deadline(), db, send)).sent, 1);
  assert.equal((await runPayNudges(deadline(), db, send)).sent, 0);
  assert.deepEqual(calls, ['pay-z-1', 'pay-z-1']);
  await ref.update({ payNudgeAt: days(-2) });
  assert.equal((await runPayNudges(deadline(), db, send)).sent, 1);
  assert.equal(calls.at(-1), 'pay-z-2');
});

scenario('Reserva protege execuções simultâneas e retoma depois da última conta concluída', async (db) => {
  const ref = db.doc('cron_progress/pay_nudges');
  await ref.set({ after: 'a', owner: 'job-antigo', until: Date.now() - 1 });
  for (const id of ['a', 'b', 'c'])
    await db.doc('users/' + id).set({ membershipStatus: 'base', createdAt: days(-2), email: id + '@example.org' });
  const sent: string[] = [];
  const job = await runPayNudges(deadline(), db, async (email) => {
    sent.push(email);
    if (email.startsWith('b')) {
      const overlapping = await runPayNudges(deadline(), db, async () => true);
      assert.equal(overlapping.busy, true);
      await db.doc('users/c').update({ membershipStatus: 'starter' });
    }
    return true;
  });
  assert.equal(job.errors, 0);
  assert.deepEqual(sent, ['b@example.org']);
  assert.equal((await ref.get()).get('after'), '');
  assert.equal((await scanAccounts(db, 'pay_nudges', ['base'], 0, async () => {})).checked, 0);
});

scenario('Renovação usa data confirmada, reenvia após falha e separa os estágios e ciclos', async (db) => {
  const ref = db.doc('users/active');
  await ref.set({ membershipStatus: 'starter', planRenewsAt: days(3), email: 'a@example.org' });
  await db.doc('users/estimated').set({ membershipStatus: 'gold', planPaidAt: days(-29) });
  const keys: string[] = [];
  let accepted = false;
  const run = () =>
    runRenewalNotices(
      deadline(),
      db,
      async (_, __, ___, ____, key) => {
        keys.push(key);
        return accepted;
      },
      async () => false,
    );
  assert.equal((await run()).failed, 1);
  accepted = true;
  assert.equal((await run()).notified, 1);
  assert.equal((await run()).notified, 0);
  assert.equal(keys[0], keys[1]);
  const renewal = days(1);
  await ref.update({ planRenewsAt: renewal, renewalNoticeFor: renewal.getTime() });
  assert.equal((await run()).notified, 1);
  assert.equal((await ref.get()).get('renewalNoticeStage'), 1);
  await ref.update({ planRenewsAt: days(2) });
  assert.equal((await run()).notified, 1);
});

scenario('Teste antigo não sobrescreve pagamento e só bloqueia empresas do teste vencido', async (db) => {
  const ref = db.doc('users/paid');
  const trial = { membershipStatus: 'trial', trialEndsAt: days(-1) };
  await ref.set(trial);
  const snapshot = await ref.get();
  await ref.update({ membershipStatus: 'starter' });
  assert.deepEqual(await expireTrial(db, snapshot.id), { status: 'starter', changed: false });
  await db.doc('users/old').set(trial);
  await db.doc('users/live').set({ ...trial, trialEndsAt: days(1) });
  for (const uid of ['old', 'paid', 'live']) {
    await db.doc('businesses/' + uid).set({ ownerUid: uid, ownerLocked: false, ownerPlan: 'pro' });
    await db.doc('review_queue/' + uid).set({ dueAt: days(1) });
  }
  assert.equal((await expireDueTrials(db, deadline())).expired, 1);
  for (const uid of ['old', 'paid', 'live']) {
    assert.equal((await db.doc('businesses/' + uid).get()).get('ownerLocked'), uid === 'old');
    assert.equal((await db.doc('review_queue/' + uid).get()).exists, uid !== 'old');
  }
});

scenario('Push respeita preferência, teste vencido, falha e limite diário por conta', async (db) => {
  const active = { membershipStatus: 'gold', activeBusinessId: 'a' };
  await db.doc('users/a').set(active);
  await db.doc('users/b').set({ ...active, reminderPush: false });
  await db.doc('users/c').set({ ...active, membershipStatus: 'trial', trialEndsAt: days(-1) });
  const calls: string[] = [];
  const run = (success: number) =>
    reviewReminders(db, deadline(), async (id) => {
      calls.push(id);
      return success;
    });
  await run(0);
  await run(1);
  await run(1);
  assert.deepEqual(calls, ['a', 'a']);
});

scenario('Resend recusado não confirma envio e uma nova tentativa usa a mesma chave', async (db) => {
  const ref = db.doc('users/demo');
  await ref.set({ membershipStatus: 'base', createdAt: days(-2), email: 'demo@example.org' });
  const original = globalThis.fetch;
  const key = process.env.RESEND_API_KEY;
  const headers: (string | null)[] = [];
  try {
    process.env.RESEND_API_KEY = 're_simulado';
    globalThis.fetch = async (_, init) => {
      headers.push(new Headers(init?.headers).get('idempotency-key'));
      return headers.length === 1
        ? Response.json({ message: 'recusado', name: 'validation_error' }, { status: 422 })
        : Response.json({ id: 'simulado' });
    };
    assert.equal((await runPayNudges(deadline(), db)).failed, 1);
    assert.equal((await ref.get()).get('payNudgeStage'), undefined);
    assert.equal((await runPayNudges(deadline(), db)).sent, 1);
    assert.deepEqual(headers, ['pay-demo-1', 'pay-demo-1']);
  } finally {
    globalThis.fetch = original;
    if (key === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = key;
  }
});
