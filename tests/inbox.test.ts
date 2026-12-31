import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp as client, deleteApp as close } from 'firebase/app';
import { getFirestore as store, connectFirestoreEmulator, getDocs, terminate } from 'firebase/firestore';
import { inboxQueries, mergeInbox } from '../src/lib/inbox-feed';
import { updateInbox } from '../src/lib/inbox-state';
import { runStaleCriticReminders } from '../src/lib/inbox-reminders';
import { inboxUrl } from '../src/lib/site';

test('link do Inbox identifica a empresa mesmo com caracteres reservados', () => {
  const url = new URL(inboxUrl('empresa & loja'));
  assert.equal(url.pathname, '/private');
  assert.equal(url.searchParams.get('business'), 'empresa & loja');
});
const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
test(
  'Inbox mantém críticas antigas, contadores da equipe e lembretes por empresa',
  { skip: !/^127\.0\.0\.1:\d+$/.test(host) },
  async () => {
    const projectId = 'demo-inbox-' + Date.now();
    const app = initializeApp({ projectId }, projectId);
    const db = getFirestore(app);
    const clientApp = client({ projectId }, projectId);
    const web = store(clientApp);
    connectFirestoreEmulator(web, '127.0.0.1', Number(host.split(':')[1]));
    try {
      const owner = { uid: 'owner' };
      const team = { uid: 'team', verifiedEmail: 'A@example.org' };
      const biz = db.doc('businesses/store');
      const col = biz.collection('private_feedbacks');
      const batch = db.batch();
      batch.set(biz, { ownerUid: 'owner', ownerPlan: 'pro', inboxNewCount: 0, companyName: 'Loja' });
      batch.set(biz.collection('members').doc('a@example.org'), { email: 'a@example.org' });
      const now = Date.now();
      const old = new Date(now - 60 * 86400000);
      const recent = new Date(now - 3600000);
      for (let i = 0; i < 210; i++)
        batch.set(col.doc('a' + i), { status: 'new', archived: i < 55, createdAt: recent });
      batch.set(col.doc('z'), { status: 'new', createdAt: old, rating: 1 });
      batch.set(col.doc('resolved'), { status: 'resolved', createdAt: old });
      batch.set(db.doc('businesses/another/private_feedbacks/z'), { status: 'new', createdAt: old });
      await batch.commit();
      async function load(history: boolean) {
        const groups = await Promise.all(inboxQueries(web, 'store', history, now).map((q) => getDocs(q)));
        return mergeInbox(groups.map((g) => g.docs.map((d) => ({ ...d.data(), id: d.id }))));
      }
      const rows = await load(false);
      assert.equal(rows.length, 156);
      assert.equal(rows.at(-1)?.id, 'z');
      assert.equal((await load(true)).length, 157);
      assert.equal(await updateInbox(db, owner, 'store', 'recount'), 156);
      await assert.rejects(updateInbox(db, { uid: 'unknown' }, 'store', 'resolve', 'z'));
      await assert.rejects(updateInbox(db, team, 'store', 'archive', 'z'));
      assert.equal(await updateInbox(db, team, 'store', 'resolve', 'z'), 155);
      assert.equal(await updateInbox(db, team, 'store', 'resolve', 'z'), 155);
      assert.equal(await updateInbox(db, owner, 'store', 'reopen', 'z'), 156);
      const sent: string[] = [];
      const notify = async (id: string, _uid: string, _company: string, items: unknown[]) => {
        sent.push(id + ':' + items.length);
        return true;
      };
      const run = () => runStaleCriticReminders(Date.now() + 15000, db, notify);
      // Mais de uma página de empresas, com retomada a partir de um cursor anterior.
      const others = db.batch();
      for (let i = 0; i < 43; i++)
        others.set(db.doc('businesses/locked' + i), {
          ownerUid: 'owner',
          ownerPlan: 'pro',
          ownerLocked: true,
        });
      others.set(db.doc('cron_progress/inbox_stale'), { after: 'locked0' });
      await others.commit();
      const failed = await runStaleCriticReminders(Date.now() + 15000, db, async () => false);
      assert.equal(failed.checked, 43);
      assert.equal(failed.notified, 0);
      assert.equal((await biz.get()).get('staleNoticeAt'), undefined);
      const results = await Promise.all([run(), run()]);
      assert.equal(results[0].notified + results[1].notified, 1);
      assert.equal((await run()).notified, 0);
      assert.deepEqual(sent, ['store:1']);
      assert.equal(await updateInbox(db, owner, 'store', 'archive', 'z'), 155);
      assert.equal((await biz.get()).get('inboxNewCount'), 155);
    } finally {
      await terminate(web);
      await close(clientApp);
      await deleteApp(app);
    }
  },
);
