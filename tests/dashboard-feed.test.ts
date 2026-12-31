import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  doc,
  getFirestore,
  terminate,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { dashboardCounts, dashboardQueries, watchPages, type FeedState } from '../src/lib/dashboard-feed';

const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
test(
  'Dashboard: períodos, perfis, contagens e paginação ao vivo com datas empatadas',
  { skip: !/^127\.0\.0\.1:\d+$/.test(host) },
  async () => {
    const now = Date.now();
    const app = initializeApp({ projectId: 'demo-dash' }, 'dashboard-' + now);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(host.split(':')[1]));
    const id = 'biz-' + now;
    const batch = writeBatch(db);
    const date = (days: number) => Timestamp.fromMillis(now - days * 86400000);
    const ref = (key: string, biz = id) => doc(db, 'businesses', biz, 'googleReviews', key);
    const row = { placeId: 'a', status: 'pending', fetchedAt: date(1), aiReply: null };
    for (let i = 0; i < 35; i++)
      batch.set(ref(String(i)), { ...row, status: i ? 'pending' : 'copied', aiReply: i ? 'IA' : null });
    for (let i = 0; i < 31; i++)
      batch.set(ref('done' + i), { ...row, status: i ? 'replied' : 'dismissed', fetchedAt: date(0) });
    batch.set(ref('other'), { ...row, placeId: 'b' });
    batch.set(ref('other', id + '2'), row);
    batch.set(ref('expired'), { ...row, fetchedAt: date(30) });
    batch.set(ref('older'), { ...row, fetchedAt: date(8), aiReply: 'IA' });
    for (const days of [1, 2, 7, 8, 40])
      batch.set(doc(db, 'businesses', id, 'testimonials', String(days)), {
        createdAt: date(days),
        status: days === 2 ? 'pending' : 'approved',
        aiReply: days === 1 ? '' : 'IA',
        aiReplyDraft: 'rascunho',
      });
    let listener: ReturnType<typeof watchPages> | undefined;
    try {
      await batch.commit();
      const week = dashboardQueries(db, id, 'a', '7', now);
      assert.deepEqual(await dashboardCounts(week), {
        google: 66,
        awaiting: 35,
        proova: 2,
        answered: 35,
        inbox: 1,
      });
      assert.deepEqual(await dashboardCounts(dashboardQueries(db, id, 'a', '30', now)), {
        google: 67,
        awaiting: 36,
        proova: 3,
        answered: 37,
        inbox: 1,
      });
      assert.deepEqual(await dashboardCounts(dashboardQueries(db, id, 'a', 'all', now)), {
        google: 67,
        awaiting: 36,
        proova: 4,
        answered: 38,
        inbox: 1,
      });
      assert.equal((await dashboardCounts(dashboardQueries(db, id, 'b', '7', now))).google, 1);
      assert.equal((await dashboardCounts(dashboardQueries(db, id, undefined, '7', now))).google, 0);
      let state: FeedState;
      listener = watchPages(week.awaiting!, (s) => {
        state = s;
      });
      async function expectPage(size: number, more: boolean) {
        for (let i = 0; i < 500 && !state.error && (state.loading || state.rows.length !== size); i++)
          await new Promise((r) => setTimeout(r, 10));
        assert.equal(state.error, false);
        assert.equal(state.loading, false);
        assert.equal(state.rows.length, size);
        assert.equal(new Set(state.rows.map((r) => r.id)).size, size);
        assert.equal(state.more, more);
        return state.rows;
      }
      const [first] = await expectPage(15, true);
      listener.more();
      await expectPage(30, true);
      listener.more();
      await expectPage(35, false);
      await updateDoc(ref(first.id), { status: 'replied' });
      assert.ok((await expectPage(34, false)).every((r) => r.id !== first.id));
      assert.equal((await dashboardCounts(week)).awaiting, 34);
    } finally {
      listener?.stop();
      await terminate(db);
      await deleteApp(app);
    }
  },
);
