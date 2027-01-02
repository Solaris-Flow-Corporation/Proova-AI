import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { validClick, clickLifetime, keys } from '../src/lib/google-click';
import { queueGoogle, runGoogle, retryGoogle } from '../src/lib/google-purchase';
import { concurrentOperation } from './emulator-contention';

test('preserva a caixa dos três IDs de clique, recusa IDs inválidos e expirados', () => {
  const at = Date.now();
  for (const kind of keys) assert.equal(validClick({ kind, value: 'Teste_aB-c', at })?.value, 'Teste_aB-c');
  for (const value of ['', 'xx@xx.com', 'a'.repeat(513)])
    assert.equal(validClick({ kind: 'gclid', value, at }), null);
  assert.equal(validClick({ kind: 'wbraid', value: 'A', at: at - clickLifetime }), null);
});

test('consentimento básico, navegação, eventos e revogação sem carregar scripts externos', async (t) => {
  process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = 'AW-12345';
  process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL = 'testLabel';
  const map = new Map<string, string>();
  const scripts: unknown[] = [];
  const win = {
    location: { pathname: '/', origin: 'https://example.test', search: '?gclid=First_Case' },
    dataLayer: [] as unknown[][],
  };
  Object.assign(globalThis, {
    window: win,
    document: {
      cookie: '',
      createElement: () => ({}),
      head: { appendChild: (s: unknown) => scripts.push(s) },
    },
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k),
      setItem: (k: string, v: string) => map.set(k, v),
      removeItem: (k: string) => map.delete(k),
    },
  });
  const { googlePage, googleEvent, chooseGoogle, syncGoogle } = require('../src/lib/google-ads');
  const payloads: any[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, '/api/google-ads/consent');
    payloads.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  });
  googlePage('/', false);
  assert.equal(map.size, 0);
  chooseGoogle(true);
  assert.equal(scripts.length, 0);
  googlePage('/', true);
  googlePage('/', true);
  assert.equal(scripts.length, 1);
  assert.equal(win.dataLayer[0][1], 'default');
  assert.equal((win.dataLayer[0][2] as any).ad_storage, 'denied');
  assert.equal((win.dataLayer[2][2] as any).ad_user_data, 'granted');
  assert.equal((win.dataLayer[2][2] as any).ad_personalization, 'denied');
  googleEvent('signup_done');
  assert.equal((win.dataLayer.at(-1)?.[2] as any).send_to, 'AW-12345/testLabel');
  win.location.search = '';
  googlePage('/pricing', true);
  const user = { getIdToken: async () => 'token' };
  await syncGoogle(user, true);
  assert.equal(payloads[0].click.value, 'First_Case');
  chooseGoogle(false);
  await syncGoogle(user, true);
  assert.equal(payloads[1].click, null);
  googleEvent('signup_done');
  assert.equal((win.dataLayer.at(-1)?.[2] as any).ad_user_data, 'denied');
});

test(
  'Data Manager simulado respeita consentimento, valor, ordem, repetição e falha transitória',
  {
    skip: !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? ''),
  },
  async (t) => {
    const app = initializeApp({ projectId: 'demo-ads-' + Date.now() }, 'ads');
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    const at = Date.now();
    Object.assign(process.env, {
      GOOGLE_ADS_MODE: 'validate',
      GOOGLE_ADS_CUSTOMER_ID: '123-456-7890',
      GOOGLE_ADS_PURCHASE_ACTION_ID: '123',
      GOOGLE_ADS_CLIENT_ID: 'test',
      GOOGLE_ADS_CLIENT_SECRET: 'test',
      GOOGLE_ADS_REFRESH_TOKEN: 'test',
    });
    const payloads: any[] = [];
    let offline = true;
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'fake' });
      assert.equal(url, 'https://datamanager.googleapis.com/v1/events:ingest');
      payloads.push(JSON.parse(String(init.body)));
      return offline ? new Response(null, { status: 503 }) : Response.json({ requestId: 'simulated' });
    });
    const sale = {
      uid: 'buyer',
      order: 'first',
      event: 'purchase_approved',
      paidAt: at,
      recurrence: 1,
      amount: 19.99,
      existing: false,
    };
    const enqueue = (extra: Partial<typeof sale>) =>
      db.runTransaction(async (tx) => queueGoogle(tx, db, { ...sale, ...extra }));
    for (const extra of [
      { recurrence: 2 },
      { event: 'subscription_renewed' },
      { existing: true },
      { amount: 0 },
    ])
      assert.equal(await enqueue(extra), undefined);
    const consent = db.doc('google_ads_consents/buyer');
    const grant = {
      click: { kind: 'gbraid', value: 'Abc', at },
      at,
      expiresAt: Timestamp.fromMillis(at + 86400000),
    };
    await runGoogle(db, (await enqueue({ order: 'no-consent' }))!);
    await consent.set({ ...grant, expiresAt: Timestamp.fromMillis(at - 1) });
    await runGoogle(db, (await enqueue({ order: 'expired' }))!);
    assert.equal(payloads.length, 0);
    await consent.set(grant);
    const id = (await enqueue({}))!;
    const job = db.doc('google_ads_purchases/' + id);
    await runGoogle(db, id);
    assert.equal((await job.get()).get('reason'), 'http_503');
    offline = false;
    await job.update({ dueAt: Timestamp.fromMillis(at) });
    await retryGoogle(db);
    await runGoogle(db, id);
    assert.equal(payloads.length, 2);
    assert.deepEqual(payloads[0], payloads[1]);
    assert.equal(payloads[0].validateOnly, true);
    assert.deepEqual(payloads[0].events[0], {
      eventSource: 'WEB',
      eventTimestamp: new Date(at).toISOString(),
      transactionId: id,
      conversionValue: 19.99,
      currency: 'BRL',
      adIdentifiers: { gbraid: 'Abc' },
    });
    assert.equal((await job.get()).get('state'), 'validated');
    assert.equal((await job.get()).get('uid'), undefined);
    process.env.GOOGLE_ADS_MODE = 'live';
    assert.equal(await enqueue({ order: 'blocked' }), undefined);
  },
);

test('repetição local ignora outros erros e limita o número de tentativas', async () => {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8191';
  let n = 0;
  await assert.rejects(
    concurrentOperation(async () => {
      n++;
      throw { code: 3, details: 'Transaction is invalid or closed.' };
    }),
  );
  assert.equal(n, 2);
  await assert.rejects(
    concurrentOperation(async () => {
      n++;
      throw Error('other');
    }),
  );
  assert.equal(n, 3);
});

test('diagnóstico autenticado usa validateOnly mesmo em modo live e ignora dados do corpo', async (t) => {
  Object.assign(process.env, {
    CRON_SECRET: 'test-secret',
    GOOGLE_ADS_MODE: 'live',
    GOOGLE_ADS_CUSTOMER_ID: '1234567890',
    GOOGLE_ADS_PURCHASE_ACTION_ID: '123',
    GOOGLE_ADS_CLIENT_ID: 'test',
    GOOGLE_ADS_CLIENT_SECRET: 'test',
    GOOGLE_ADS_REFRESH_TOKEN: 'test',
  });
  const { POST } = require('../src/app/api/google-ads/validate/route');
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'fake' });
    const payload = JSON.parse(String(init.body));
    assert.equal(payload.validateOnly, true);
    assert.equal(payload.events[0].adIdentifiers.gclid, 'ProovaValidationOnly');
    return Response.json({ requestId: 'fake' });
  });
  assert.equal((await POST(new Request('http://localhost'))).status, 401);
  assert.equal(calls.length, 0);
  const res = await POST(
    new Request('http://localhost', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-secret' },
      body: '{"validateOnly":false}',
    }),
  );
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  assert.equal((await res.json()).validateOnly, true);
});
