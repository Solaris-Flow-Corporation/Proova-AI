import { concurrentOperation } from './emulator-contention';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getFirestore,
  connectFirestoreEmulator,
  terminate,
  getDocs,
  getDoc,
  doc,
  setDoc,
  collection,
  writeBatch,
  Timestamp,
  onSnapshot,
} from 'firebase/firestore';
import { activeTickets } from '../src/lib/support-ticket';
import { historyQuery, DAY, PAGE } from '../src/lib/support-history';
import { closeSupportTicket, supportPresence, replyToTicket } from '../src/lib/support-close';

const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
const skip = !/^127\.0\.0\.1:\d+$/.test(host);
function setup() {
  const key = 'demo-support-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const app = initializeApp({ projectId: key }, key);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', Number(host.split(':')[1]));
  return {
    db,
    done: async () => {
      await terminate(db);
      await deleteApp(app);
    },
  };
}

test('Fila escolhe o chamado aberto mais recente por conta e desempata por ID', () => {
  const row = { userId: 'a', status: 'open', createdAt: Timestamp.fromMillis(1) };
  const tickets = [
    { ...row, id: 'a' },
    { ...row, id: 'z' },
    { ...row, id: 'closed', status: 'resolved', createdAt: Timestamp.fromMillis(10) },
    { ...row, id: 'other', userId: 'b', createdAt: Timestamp.fromMillis(2) },
    { ...row, id: 'x', status: 'closed' },
  ];
  assert.deepEqual(
    activeTickets(tickets).map((t) => t.id),
    ['other', 'z'],
  );
  assert.deepEqual(
    activeTickets(tickets.reverse()).map((t) => t.id),
    ['other', 'z'],
  );
});

test(
  'Histórico recebe novas respostas após 205 mensagens e diferencia o período do cliente e do suporte',
  { skip },
  async () => {
    const { db, done } = setup();
    try {
      const now = Date.now();
      const ref = collection(db, 'users/a/support_messages');
      const batch = writeBatch(db);
      for (let i = 0; i < 205; i++)
        batch.set(doc(ref, String(i).padStart(3, '0')), {
          createdAt: Timestamp.fromMillis(now - 1000),
          text: String(i),
        });
      batch.set(doc(ref, 'old'), { createdAt: Timestamp.fromMillis(now - DAY - 1) });
      batch.set(doc(db, 'users/b/support_messages/other'), { createdAt: Timestamp.now() });
      await batch.commit();
      const q = historyQuery(db, 'a', PAGE, now - DAY);
      const page = await getDocs(q);
      assert.equal(page.size, 101);
      assert.equal(page.docs.slice(-PAGE)[0].id, '105');
      assert.equal(page.docs.at(-1)?.id, '204');
      const next = await getDocs(historyQuery(db, 'a', PAGE * 2, now - DAY));
      assert.equal(next.docs.slice(-PAGE * 2)[0].id, '005');
      assert.equal((await getDocs(historyQuery(db, 'a', 300, now - DAY))).size, 205);
      assert.equal((await getDocs(historyQuery(db, 'a', 300))).size, 206);
      const reply = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          stop();
          reject(new Error('Resposta fora da janela'));
        }, 5000);
        const stop = onSnapshot(
          q,
          (snap) => {
            if (snap.docs.at(-1)?.id === 'new') {
              clearTimeout(timeout);
              stop();
              resolve();
            }
          },
          reject,
        );
      });
      await setDoc(doc(ref, 'new'), { createdAt: Timestamp.fromMillis(now + 1), sender: 'support' });
      await reply;
    } finally {
      await done();
    }
  },
);

test('Presença e conclusão afetam apenas o protocolo exibido e não repetem os avisos', { skip }, async () => {
  const { db, done } = setup();
  try {
    const ref = (id: string) => doc(db, 'support_tickets', id);
    for (const id of ['a', 'b']) await setDoc(ref(id), { userId: 'customer', status: 'open' });
    assert.equal(await supportPresence(db, 'customer', 'b', 'first', true), true);
    assert.equal(await supportPresence(db, 'customer', 'b', 'second', true), false);
    await supportPresence(db, 'customer', 'b', 'first', false);
    assert.equal((await getDoc(ref('b'))).get('isSupportInChat'), true);
    await assert.rejects(closeSupportTicket(db, 'wrong', 'b'));
    await closeSupportTicket(db, 'customer', 'b');
    await assert.rejects(closeSupportTicket(db, 'customer', 'b'));
    await assert.rejects(replyToTicket(db, 'customer', 'b', 'resposta atrasada'));
    assert.equal((await getDoc(ref('a'))).exists(), true);
    assert.equal((await getDoc(ref('b'))).exists(), false);
    assert.equal((await getDocs(collection(db, 'users/customer/support_messages'))).size, 2);
  } finally {
    await done();
  }
});

import { initializeApp as admin, deleteApp as close } from 'firebase-admin/app';
import { getFirestore as store } from 'firebase-admin/firestore';
import { openSupportTicket } from '../src/lib/support-open';

test('Abertura em dois aparelhos cria um único chamado e um protocolo', { skip }, async () => {
  const projectId = 'demo-open-' + Date.now();
  const app = admin({ projectId }, projectId);
  const db = store(app);
  try {
    await db.doc('users/client').set({ name: 'Teste', membershipStatus: 'starter' });
    await db.doc('support_tickets/old').set({ userId: 'client', status: 'closed' });
    const results = await Promise.all([1, 2].map(() => concurrentOperation(() => openSupportTicket(db, 'client'))));
    assert.equal(results.filter((r) => r.created).length, 1);
    assert.equal(results[0].id, results[1].id);
    assert.equal((await db.collection('users/client/support_messages').get()).size, 1);
    assert.equal((await db.doc('support_tickets/' + results[0].id).get()).get('membershipStatus'), 'starter');
  } finally {
    await close(app);
  }
});
