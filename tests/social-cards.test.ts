import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator, doc, getFirestore, terminate, Timestamp, writeBatch, type Query,
} from 'firebase/firestore';
import { dashboardQueries, watchPages, emptyFeed } from '../src/lib/dashboard-feed';
import { matchesCard, socialCards } from '../src/lib/social-cards';
import { REVIEW_RETENTION_MS } from '../src/lib/reviews/types';

test('Social Cards respeita o local, a validade, a nota e o texto', () => {
  const row = { id: 'a', rating: 4, placeId: 'p', text: 'Muito bom', fetchedAt: Timestamp.now() };
  const cards = socialCards([{ id: 'a', userName: 'Ana' }], [
    row, { ...row, rating: 3 }, { ...row, text: '   ' }, { ...row, placeId: 'outro' },
    { ...row, fetchedAt: Timestamp.fromMillis(Date.now() - REVIEW_RETENTION_MS) },
  ], 'p');
  assert.deepEqual(cards.map(c => c.id), ['google:a', 'proova:a']);
  assert.equal(socialCards([], [row], undefined).length, 0);
  assert.ok(matchesCard(cards[0], ' BOM '));
  assert.ok(matchesCard(cards[1], 'ana'));
});

async function readPages(source: Query) {
  let state = emptyFeed;
  const listener = watchPages(source, value => { state = value; });
  try {
    for (const size of [15, 30, 34]) {
      for (let i = 0; i < 500 && state.loading; i++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(state.error, false);
      assert.equal(state.rows.length, size);
      assert.equal(new Set(state.rows.map(r => r.id)).size, size);
      assert.equal(state.more, size < 34);
      if (state.more) listener.more();
    }
    return state.rows;
  } finally {
    listener.stop();
  }
}

const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
test('Social Cards alcança as duas fontes após 30 registros com a mesma data', {
  skip: !/^127\.0\.0\.1:\d+$/.test(host),
}, async () => {
  const app = initializeApp({ projectId: 'demo-social' }, 'social');
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', Number(host.split(':')[1]));
  try {
    const stamp = Timestamp.now();
    const id = 'empresa-' + stamp.toMillis();
    const batch = writeBatch(db);
    for (let i = 0; i < 35; i++) {
      const key = String(i).padStart(2, '0');
      batch.set(doc(db, 'businesses', id, 'testimonials', key), {
        createdAt: stamp, status: i === 34 ? 'pending' : 'approved', userName: 'Nome ' + key,
      });
      batch.set(doc(db, 'businesses', id, 'googleReviews', key), {
        fetchedAt: stamp, placeId: i === 34 ? 'outro' : 'p', rating: i ? 2 : 5, text: 'Google ' + key,
      });
    }
    await batch.commit();
    const q = dashboardQueries(db, id, 'p', 'all', Date.now());
    const cards = socialCards(await readPages(q.proova), await readPages(q.google!), 'p');
    assert.equal(cards.length, 35);
    assert.deepEqual(cards.filter(c => matchesCard(c, '00')).map(c => c.id), ['google:00', 'proova:00']);
  } finally {
    await terminate(db);
    await deleteApp(app);
  }
});
