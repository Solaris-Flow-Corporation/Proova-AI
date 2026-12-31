import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { runInboxRetention } from '../src/lib/inbox-retention';
import { attachFeedbackContact, contactFields } from '../src/lib/feedback-contact';

const skip = !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '');
const ago = (days: number) => new Date(Date.now() - days * 86_400_000);

test('Contato inicial em depoimento público fica separado, inclusive e-mail legado', () => {
  const result = contactFields(false, 'A@example.org', null);
  assert.deepEqual(result.fields, { hasContact: true });
  assert.equal(result.separate?.contact, 'a@example.org');
  assert.equal(contactFields(true, '', '+5583999999999').fields.contactInfo, '+5583999999999');
});

test(
  'Retenção retoma após interrupção, passa de 500 empresas e 200 itens e protege reabertos',
  { skip },
  async () => {
    const projectId = 'demo-ret-' + Date.now();
    const app = initializeApp({ projectId }, projectId);
    const db = getFirestore(app);
    try {
      const companies = db.collection('businesses');
      const batch = db.batch();
      for (let i = 0; i < 500; i++) batch.set(companies.doc(String(i).padStart(3, '0')), { ownerUid: 'x' });
      await batch.commit();
      const last = companies.doc('500');
      const more = db.batch();
      more.set(last, { ownerUid: 'y' });
      const inbox = companies.doc('000').collection('private_feedbacks');
      for (let i = 0; i < 210; i++) {
        more.set(inbox.doc(String(i)), { createdAt: ago(150), status: 'new', userName: 'Ana' });
      }
      const old = {
        createdAt: ago(120),
        status: 'resolved',
        resolvedAt: ago(91),
        contactInfo: '+5583999999999',
        contactAt: ago(120),
        userName: 'Ana',
        userEmail: 'a@example.org',
        rating: 2,
        hasContact: true,
        text: 'Oi',
      };
      more.set(inbox.doc('z'), old);
      more.set(inbox.doc('reopened'), { ...old, status: 'new' });
      more.set(inbox.doc('recent'), { ...old, resolvedAt: ago(89) });
      more.set(last.collection('private_feedbacks').doc('end'), old);
      await more.commit();
      assert.equal((await runInboxRetention(0, db)).checked, 0);
      const first = await runInboxRetention(Date.now() + 30000, db, 1);
      assert.equal(first.complete, false);
      assert.equal(first.checked, 9);
      const rest = await runInboxRetention(Date.now() + 60000, db);
      assert.equal(first.checked + rest.checked, 501);
      assert.equal(rest.anonymized, 2);
      assert.equal(rest.complete, true);
      const data = (await inbox.doc('z').get()).data()!;
      assert.equal(data.userName, 'Cliente');
      assert.equal(data.hasContact, false);
      assert.equal(data.text, 'Oi');
      for (const field of ['userEmail', 'contactInfo', 'contactAt']) assert.ok(!(field in data));
      for (const id of ['recent', 'reopened']) assert.equal((await inbox.doc(id).get()).get('userName'), 'Ana');
    } finally {
      await deleteApp(app);
    }
  },
);

test('Expiração concorrente não duplica estrelas e recalcula apenas pendências visíveis', { skip }, async () => {
  const projectId = 'demo-exp-' + Date.now();
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  try {
    const biz = db.doc('businesses/a');
    const inbox = biz.collection('private_feedbacks');
    const batch = db.batch();
    batch.set(biz, { inboxNewCount: 90, purgedRatings: { 2: 1 } });
    for (let i = 0; i < 41; i++)
      batch.set(inbox.doc(String(i)), {
        status: 'new',
        archived: i === 0,
        rating: i === 1 ? 2.5 : 2,
        createdAt: ago(731),
      });
    batch.set(inbox.doc('open'), { status: 'new', createdAt: ago(729) });
    batch.set(inbox.doc('hidden'), { status: 'new', archived: true, createdAt: ago(10) });
    await batch.commit();
    const runs = await Promise.all([1, 2].map(() => runInboxRetention(Date.now() + 30000, db)));
    assert.equal(runs[0].deleted + runs[1].deleted, 41);
    assert.deepEqual((await biz.get()).get('purgedRatings'), { 2: 41 });
    assert.equal((await biz.get()).get('inboxNewCount'), 1);
    assert.equal((await inbox.get()).size, 2);
  } finally {
    await deleteApp(app);
  }
});

test('Contato posterior é único e privado, com prazo de 30 minutos', { skip }, async () => {
  const projectId = 'demo-contact-' + Date.now();
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  try {
    const biz = db.doc('businesses/a');
    const item = { rating: 2, createdAt: new Date() };
    const feedback = biz.collection('private_feedbacks').doc('id');
    await feedback.set(item);
    const send = (contact: string) => attachFeedbackContact(db, 'a', 'private_feedbacks', 'id', contact);
    const results = await Promise.all([send('a@example.org'), send('b@example.org')]);
    assert.equal(results.filter((r) => r.status === 409).length, 1);
    assert.equal((await feedback.get()).get('hasContact'), true);
    await feedback.set({ ...item, createdAt: ago(1) });
    assert.equal((await send('a@example.org')).status, 410);
    const legacy = biz.collection('testimonials').doc('legacy');
    await legacy.set(item);
    await attachFeedbackContact(db, 'a', 'testimonials', 'legacy', 'a@example.org');
    assert.equal((await legacy.get()).get('contactInfo'), undefined);
    assert.equal(
      (await biz.collection('testimonial_contacts').doc('legacy').get()).get('contact'),
      'a@example.org',
    );
  } finally {
    await deleteApp(app);
  }
});

test('Migra contatos antigos em páginas, preservando o contato privado e o texto público', { skip }, async () => {
  const projectId = 'demo-legacy-' + Date.now();
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  try {
    const biz = db.doc('businesses/legacy');
    const batch = db.batch();
    batch.set(biz, { ownerUid: 'owner' });
    for (let i = 0; i < 9; i++)
      batch.set(biz.collection('testimonials').doc(String(i)), {
        userEmail: 'a@example.org',
        contactInfo: '+5583999999999',
        text: 'Bom',
      });
    const saved = biz.collection('testimonial_contacts').doc('0');
    batch.set(saved, { contact: 'b@example.org' });
    await batch.commit();
    const result = await runInboxRetention(Date.now() + 30000, db);
    assert.equal(result.migrated, 9);
    assert.equal(result.complete, true);
    assert.equal((await saved.get()).get('contact'), 'b@example.org');
    assert.equal((await saved.get()).get('legacyEmail'), 'a@example.org');
    for (const doc of (await biz.collection('testimonials').get()).docs) {
      assert.deepEqual(doc.data(), { text: 'Bom', hasContact: true });
    }
    assert.equal((await runInboxRetention(Date.now() + 30000, db)).migrated, 0);
  } finally {
    await deleteApp(app);
  }
});
