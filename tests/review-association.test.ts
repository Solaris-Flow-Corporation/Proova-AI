import { concurrentOperation } from './emulator-contention';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { normalizeApifyItems } from '../src/lib/reviews/apify';

const place = 'ChIJ-company-one';
const other = 'ChIJ-company-two';
const sample = { reviewId: 'item', stars: 5, text: 'ótimo' };
test('avaliação aninhada herda o local e rejeita divergências', () => {
  const rows = normalizeApifyItems([
    { placeId: place, reviews: [sample, { ...sample, reviewId: 'bad', placeId: other }] },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.reviewId, r.placeId]),
    [['item', place]],
  );
});

test(
  'importação vinculada ao local e cobrança única por avaliação',
  {
    skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-reviews-' + Date.now() });
    const db = getFirestore(app);
    t.after(async () => {
      await deleteApp(app);
    });
    const stub = (file: string, exports: unknown) => {
      const id = require.resolve(file);
      require.cache[id] = { id, filename: id, loaded: true, exports } as NodeModule;
    };
    const uid = 'owner';
    let generations = 0;
    let generate = async () => 'Obrigado';
    stub('../src/lib/firebase-admin', {
      adminDb: () => db,
      adminAuth: () => ({ verifyIdToken: async () => ({ uid }) }),
    });
    stub('../src/ai/reply', {
      generateReply: async () => {
        generations++;
        return generate();
      },
    });
    process.env.APIFY_TOKEN = 'mock';
    process.env.APIFY_WEBHOOK_SECRET = 'fixture';
    let runs = 0;
    let reads = 0;
    let rows: unknown[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      if (init.method === 'POST') {
        runs++;
        return Response.json({ data: { id: 'run' + runs, defaultDatasetId: 'dataset' + runs } });
      }
      reads++;
      return Response.json(rows);
    });
    const { startSyncForBusiness } = require('../src/lib/reviews/sync');
    const hook = require('../src/app/api/webhooks/apify/route').POST;
    const update = require('../src/app/api/google-place/route').POST;
    const { monthKey } = require('../src/lib/ai-quota');
    await db.doc('users/' + uid).set({ membershipStatus: 'gold' });
    const usage = db.doc('users/' + uid + '/usage/' + monthKey());
    const credits = async () => (await usage.get()).get('aiReplies') || 0;
    const biz = db.doc('businesses/b1');
    const col = biz.collection('googleReviews');
    await biz.set({ ownerUid: uid, ownerPlan: 'pro', googlePlaceId: place });
    async function link(placeId: string) {
      const res = await update(
        new Request('http://localhost', {
          method: 'POST',
          headers: { authorization: 'Bearer mock' },
          body: JSON.stringify({ businessId: 'b1', placeId }),
        }),
      );
      assert.equal(res.status, 200);
    }
    async function begin() {
      await biz.update({ lastReviewSyncAt: new Date(0) });
      assert.ok((await startSyncForBusiness('b1', 'manual')).started);
    }
    async function deliver(id = runs, dataset = runs) {
      const res = await hook(
        new Request('http://localhost?biz=b1&secret=fixture', {
          method: 'POST',
          body: JSON.stringify({
            resource: { id: 'run' + id, defaultDatasetId: 'dataset' + dataset, status: 'SUCCEEDED' },
          }),
        }),
      );
      assert.equal(res.status, 200);
      return res.json();
    }
    await begin();
    await deliver(99);
    await deliver(1, 99);
    assert.equal(reads, 0);
    rows = [{ ...sample, placeId: other }];
    await deliver();
    assert.equal(generations, 0);
    assert.equal((await col.get()).size, 0);
    rows = [
      { ...sample, placeId: place },
      { ...sample, reviewId: 'wrong', placeId: other },
    ];
    const results = await Promise.all([deliver(), deliver(), deliver()]);
    assert.equal(
      results.reduce((sum, r) => sum + r.saved, 0),
      1,
    );
    assert.equal(generations, 1);
    assert.equal(await credits(), 1);
    assert.equal((await col.get()).size, 1);
    assert.equal((await col.doc('item').get()).get('aiReply'), 'Obrigado');
    await begin();
    await deliver();
    assert.equal(generations, 1);
    await link(other);
    assert.equal((await biz.get()).get('reviewsBackfilled'), false);
    assert.equal((await startSyncForBusiness('b1', 'manual')).started, false);
    await deliver();
    assert.equal((await biz.get()).get('reviewsBackfilled'), false);
    await begin();
    await deliver(2, 2);
    assert.equal(generations, 1);
    rows = [{ ...sample, reviewId: 'failure', placeId: other }];
    generate = async () => {
      throw Error('simulado');
    };
    await deliver();
    assert.equal(await credits(), 1);
    assert.equal((await col.doc('failure').get()).get('aiReply'), null);
    await begin();
    rows = [{ ...sample, reviewId: 'changed', placeId: other }];
    generate = async () => {
      await link(place);
      return 'atrasada';
    };
    await deliver();
    assert.equal(await credits(), 1);
    assert.equal((await col.doc('changed').get()).exists, false);
    assert.equal((await biz.get()).get('reviewsBackfilled'), false);
    await begin();
    await usage.update({ aiReplies: 1000 });
    rows = [{ ...sample, reviewId: 'quota' }];
    await deliver();
    assert.equal(generations, 3);
    assert.equal(await credits(), 1000);
    assert.equal((await db.collection('review_ai_holds').get()).size, 0);
    const { recoverReviewCredits } = require('../src/lib/reviews/credits');
    const oldMonth = db.doc('users/' + uid + '/usage/2025-01');
    await oldMonth.set({ aiReplies: 1 });
    const review = col.doc('interrupted');
    await review.set({ runId: 'timeout', aiPending: true });
    await db
      .collection('review_ai_holds')
      .add({ review, usage: oldMonth, runId: 'timeout', expiresAt: new Date(0) });
    await Promise.all([1, 2].map(() => concurrentOperation(() => recoverReviewCredits(db))));
    assert.equal((await oldMonth.get()).get('aiReplies'), 0);
    assert.equal((await review.get()).get('aiPending'), false);
    assert.equal(await credits(), 1000);
    assert.equal((await col.doc('quota').get()).get('placeId'), place);
  },
);
