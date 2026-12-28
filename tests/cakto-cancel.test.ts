import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cancelPrevious } from '../src/lib/billing/cakto-cancel';

const email = 'owner@example.test';
const job = {
  uid: 'user',
  previous: 'old',
  previousPlan: 'starter',
  subscription: 'new',
  plan: 'gold',
  order: 'purchase',
  previousEmails: [email],
  email,
};
const env = { CAKTO_CLIENT_ID: 'example', CAKTO_CLIENT_SECRET: 'mock' };

function fixture() {
  const old = { id: 'old', status: 'active', parent_order: 'original', createdAt: '2025-01-01' };
  const next = { id: 'new', status: 'active', parent_order: 'purchase', createdAt: '2026-01-01' };
  const original = { id: 'original', subscription: 'old', product: { name: 'Starter' }, customer: { email } };
  const purchase = {
    id: 'purchase',
    subscription: { id: 'new' },
    status: 'paid',
    product: { name: 'Mensal' },
    customer: { email },
  };
  const resources: Record<string, unknown> = {
    'token/': { access_token: 'mock' },
    'subscriptions/old/': old,
    'subscriptions/new/': next,
    'orders/original/': original,
    'orders/purchase/': purchase,
  };
  const posts: string[] = [];
  const http: typeof fetch = async (url, init) => {
    const path = String(url).replace('https://api.cakto.com.br/public_api/', '');
    if (path.endsWith('/cancel/')) {
      posts.push(path);
      assert.equal(init?.method, 'POST');
      old.status = 'canceled';
      throw new Error('connection lost after POST');
    }
    assert.ok(resources[path]);
    return Response.json(resources[path]);
  };
  const run = (sent = false, current = true) => cancelPrevious(job, sent, async () => current, http, env);
  return { old, next, original, purchase, posts, run };
}

test('confirma cancelamento por consulta mesmo com resposta perdida e só cancela a antiga', async () => {
  const f = fixture();
  assert.equal(await f.run(), 'done');
  assert.equal(await f.run(true), 'done');
  assert.deepEqual(f.posts, ['subscriptions/old/cancel/']);
});

for (const [name, change] of Object.entries<(f: ReturnType<typeof fixture>) => void>({
  pendente: (f) => {
    f.purchase.status = 'pending';
  },
  autorizado: (f) => {
    f.purchase.status = 'authorized';
  },
  estornado: (f) => {
    f.purchase.status = 'refunded';
  },
  inativa: (f) => {
    f.next.status = 'inactive';
  },
  anterior: (f) => {
    f.next.createdAt = '2023-01-01';
  },
  titular: (f) => {
    f.original.customer.email = 'other@example.test';
  },
  comprador: (f) => {
    f.purchase.customer.email = 'other@example.test';
  },
  plano: (f) => {
    f.purchase.product.name = 'Starter';
  },
  pedido: (f) => {
    f.next.parent_order = 'other';
  },
  assinatura: (f) => {
    f.purchase.subscription.id = 'old';
  },
  encerrada: (f) => {
    f.old.status = 'canceled';
  },
})) {
  test('não envia cancelamento com ' + name, async () => {
    const f = fixture();
    change(f);
    await f.run();
    assert.deepEqual(f.posts, []);
  });
}

test('tarefa obsoleta ou já enviada nunca repete POST', async () => {
  const f = fixture();
  assert.equal(await f.run(false, false), 'stale');
  assert.equal(await f.run(true), 'unconfirmed');
  assert.deepEqual(f.posts, []);
});
