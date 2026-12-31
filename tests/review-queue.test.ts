import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligible, scheduledAt, seedQueue, REVIEW_QUEUE } from '../src/lib/reviews/queue';
import { reviewDay, AUTO_GAP_MS } from '../src/lib/reviews/refresh-window';

const hour = 3600000;
const company = { ownerPlan: 'pro', googlePlaceId: 'place' };

test('fila exige plano elegível, perfil do Google e acesso ativo', () => {
  assert.ok(eligible(company));
  for (const change of [
    { ownerPlan: 'premium' },
    { ownerLocked: true },
    { isDemo: true },
    { googlePlaceId: '' },
  ])
    assert.equal(eligible({ ...company, ...change }), false);
  assert.equal(eligible(undefined), false);
});

test('distribui mil empresas pelas 24 horas e mantém a cota de Brasília após atrasos', () => {
  const now = Date.parse('2026-12-20T23:55:00-03:00');
  const buckets = Array(24).fill(0);
  for (let i = 0; i < 1000; i++) {
    const id = 'empresa-' + i;
    const first = scheduledAt(id, now);
    assert.ok(first >= now && first < now + 24 * hour);
    buckets[new Date(first).getUTCHours()]++;
    for (const at of [first, first + 7 * hour, now]) {
      const next = scheduledAt(id, at, true, at);
      assert.ok(next >= at + AUTO_GAP_MS);
      assert.notEqual(reviewDay(next), reviewDay(at));
      assert.equal(reviewDay(next), reviewDay(at + 24 * hour));
    }
  }
  assert.ok(buckets.every((n) => n >= 15 && n <= 75));
});

test(
  'emulador local: migração, concorrência, recusa, resposta ambígua e bloqueio',
  {
    skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  },
  async (t) => {
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const app = initializeApp({ projectId: 'demo-queue-' + Date.now() });
    const db = getFirestore(app);
    t.after(async () => {
      await deleteApp(app);
    });
    const { startSyncForBusiness } = await import('../src/lib/reviews/sync');
    const batch = db.batch();
    for (let i = 0; i < 301; i++) batch.set(db.doc('businesses/b' + i), company);
    await batch.commit();
    assert.equal(await seedQueue(db, Date.now() + hour), 300);
    assert.equal(await seedQueue(db, Date.now() + hour), 1);
    assert.equal(await seedQueue(db, Date.now() + hour), 0);
    const task = db.doc(REVIEW_QUEUE + '/b0');
    const due = () => task.update({ dueAt: new Date(0) });
    const run = () => startSyncForBusiness('b0', 'automatic');
    process.env.APIFY_TOKEN = 'mock';
    process.env.APIFY_WEBHOOK_SECRET = 'mock';
    let status = 429;
    const mock = t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ data: { id: 'fake', defaultDatasetId: 'fake-dataset' } }, { status }),
    );
    await due();
    await assert.rejects(run());
    assert.equal((await task.get()).get('status'), 'rejected');
    await due();
    status = 201;
    const pair = await Promise.all([run(), run()]);
    assert.equal(pair.filter((r) => r.started).length, 1);
    assert.equal(mock.mock.callCount(), 2);
    await due();
    await db.doc('businesses/b0').update({ lastReviewSyncAt: new Date(0) });
    assert.equal((await run()).started, false);
    await due();
    await db.doc('businesses/b0').update({ ownerLocked: true });
    await run();
    assert.equal((await task.get()).exists, false);
    assert.equal(mock.mock.callCount(), 2);
    status = 503;
    const other = db.doc(REVIEW_QUEUE + '/b1');
    await other.update({ dueAt: new Date(0) });
    await assert.rejects(startSyncForBusiness('b1', 'automatic'));
    assert.equal((await other.get()).get('status'), 'unconfirmed');
    assert.equal((await startSyncForBusiness('b1', 'automatic')).started, false);
    assert.equal(mock.mock.callCount(), 3);

    const { GET } = await import('../src/app/api/cron/reviews/route');
    process.env.CRON_SECRET = 'mock-cron';
    const url = 'http://localhost/api/cron/reviews';
    assert.equal((await GET(new Request(url))).status, 401);
    const cron = async () =>
      (
        await GET(
          new Request(url, {
            headers: { authorization: 'Bearer mock-cron' },
          }),
        )
      ).json();
    status = 201;
    const manual = await startSyncForBusiness('b2', 'manual');
    assert.ok(manual.started);
    for (const id of ['b2', 'b3']) await db.doc(REVIEW_QUEUE + '/' + id).update({ dueAt: new Date(0) });
    const result = await cron();
    assert.equal(result.started, 1);
    assert.equal(result.skipped, 1);
    assert.equal(result.failed, 0);
    assert.equal(
      (await db.doc(REVIEW_QUEUE + '/b2').get()).get('dueAt').toMillis(),
      manual.lastAt + AUTO_GAP_MS,
    );
    assert.equal((await cron()).started, 0);
    assert.equal(mock.mock.callCount(), 5);
  },
);
