import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Somente no emulador local. Sem acesso a Cakto, Resend, Meta ou Firebase de produção.
test(
  'cobrança, assinatura e resgate por pedido no Firestore',
  {
    skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || ''),
  },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-billing-' + Date.now() });
    const db = getFirestore(app);
    t.after(async () => {
      await deleteApp(app);
    });
    const uid = 'demo';
    const user = db.doc('users/' + uid);
    let code = '';
    const stub = (file: string, exports: unknown) => {
      const id = require.resolve(file);
      require.cache[id] = { id, filename: id, loaded: true, exports } as NodeModule;
    };
    stub('../src/lib/firebase-admin', {
      adminDb: () => db,
      adminAuth: () => ({ verifyIdToken: async () => ({ uid }) }),
    });
    stub('../src/lib/billing/email', {
      sendClaimCodeEmail: async (_: string, value: string) => {
        code = value;
        return true;
      },
    });
    stub('next/server', { NextResponse: require('next/server').NextResponse, after: () => {} });
    stub('../src/lib/welcome-email', { sendWelcomeEmailOnce: async () => {} });
    stub('../src/lib/business-plan-sync', { syncBusinessesPlan: async () => {} });
    stub('../src/lib/meta-purchase', { metaPurchase: async () => {} });
    t.mock.method(globalThis, 'fetch', async () => {
      throw Error('network disabled');
    });
    process.env.CAKTO_WEBHOOK_SECRET = 'test';
    process.env.GOOGLE_ADS_MODE = 'validate';
    process.env.CAKTO_AUTO_CANCEL_PREVIOUS = 'false';
    const hook = require('../src/app/api/webhook/cakto/route').POST;
    const request = require('../src/app/api/billing/claim/request/route').POST;
    const confirm = require('../src/app/api/billing/claim/confirm/route').POST;
    const email = 'buyer@example.test';
    const req = (body: object) =>
      new Request('http://localhost', {
        method: 'POST',
        headers: { authorization: 'Bearer test' },
        body: JSON.stringify(body),
      });
    const fire = async (
      id: string,
      sub: string,
      product: string,
      status = 'paid',
      event = 'purchase_approved',
      external_id?: string,
    ) => {
      const res = await hook(
        req({
          secret: 'test',
          event,
          data: {
            id,
            status,
            amount: 19.99,
            external_id,
            customer: { email },
            subscription: { id: sub },
            product: { name: product },
          },
        }),
      );
      assert.equal(res.status, 200);
      return (await res.json()).outcome;
    };
    const send = async () => {
      await db.doc('claim_codes/' + uid).delete();
      code = '';
      await request(req({ email }));
      assert.ok(code);
    };
    await user.set({ membershipStatus: 'base', email: 'login@example.test' });
    await fire('annual', 'a', 'Anual', 'authorized');
    assert.equal((await db.collection('pending_plans').get()).size, 0);
    assert.equal(await fire('annual', 'a', 'Anual'), 'pending_claim');
    await send();
    assert.equal(await fire('starter', 'b', 'Starter'), 'pending_claim');
    assert.equal((await confirm(req({ code }))).status, 409);
    assert.equal((await user.get()).get('membershipStatus'), 'base');
    assert.equal((await db.collection('pending_plans').where('status', '==', 'open').get()).size, 2);
    await fire('annual', 'a', 'Anual', 'canceled', 'subscription_canceled');
    await send();
    await fire('starter', 'b', 'Starter', 'canceled', 'subscription_canceled');
    await fire('replacement', 'c', 'Starter');
    assert.equal((await confirm(req({ code }))).status, 409);
    await send();
    const pair = await Promise.all([confirm(req({ code })), confirm(req({ code }))]);
    assert.equal(pair.filter((r) => r.ok).length, 1);
    assert.equal((await user.get()).get('caktoSubscriptionId'), 'c');
    assert.equal((await db.doc('pending_plans/replacement').get()).get('status'), 'claimed');
    assert.equal(await fire('switch', 'd', 'Anual', 'authorized', 'purchase_approved', uid), 'ignored');
    assert.equal((await user.get()).get('membershipStatus'), 'starter');
    assert.equal(await fire('other', 'e', 'Starter', 'paid', 'purchase_approved', uid), 'manual_review');
    assert.equal((await user.get()).get('caktoSubscriptionId'), 'c');
    assert.equal(await fire('switch', 'd', 'Anual', 'paid', 'purchase_approved', uid), 'activated');
    assert.equal(await fire('cycle', 'd', 'Anual', 'paid', 'subscription_renewed'), 'activated');
    assert.equal(await fire('cycle', 'd', 'Anual', 'paid', 'subscription_renewed'), 'duplicate');
    await fire('replacement', 'c', 'Starter', 'canceled', 'subscription_canceled');
    assert.equal((await user.get()).get('membershipStatus'), 'enterprise');
    assert.equal((await db.collection('cakto_switches').get()).size, 0);
    // Resgate seguido de troca, renovação e reenvio gera apenas uma aquisição.
    const jobs = db.collection('google_ads_purchases');
    const first = await jobs.get();
    assert.equal(first.size, 1);
    assert.equal(first.docs[0].get('value'), 19.99);
    const newUid = 'new-user';
    await db.doc('users/' + newUid).set({membershipStatus:'base',email});
    assert.equal(await fire('new-order', 'new-sub', 'Starter', 'paid', 'purchase_approved', newUid), 'activated');
    assert.equal(await fire('new-order', 'new-sub', 'Starter', 'paid', 'purchase_approved', newUid), 'duplicate');
    assert.equal((await jobs.get()).size, 2);
  },
);
