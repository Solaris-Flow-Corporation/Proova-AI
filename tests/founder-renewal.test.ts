import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { identity, ledgerPath, recordFounder, summary, type Ledger } from '../src/lib/billing/founders';
import { founderCents, priceAlert } from '../src/lib/billing/founder-price';
import { decide, type Plan } from '../src/lib/billing/cakto';

const who = identity('user', 'customer@example.org');
const initial = {
  who,
  order: 'order-1',
  subscription: 'sub-1',
  plan: 'starter' as Plan,
  event: 'purchase_approved',
};
const renewal = { ...initial, order: 'order-2', event: 'subscription_renewed' };

function fixture(plan: Plan = 'starter') {
  const values = new Map<string, unknown>();
  const book = (): Ledger => values.get(ledgerPath) as Ledger;
  values.set(ledgerPath, {
    holds: [],
    members: [{ ...who, plan, order: initial.order, subscription: initial.subscription, active: true }],
  });
  const ref = (path: string): any => ({
    path,
    collection: (name: string) => ({ doc: (id: string) => ref(path + '/' + name + '/' + id) }),
  });
  const db = { doc: ref } as unknown as Firestore;
  const tx = {
    getAll: (...refs: { path: string }[]) =>
      refs.map((r) => ({ exists: values.has(r.path), data: () => structuredClone(values.get(r.path)) })),
    set: (r: { path: string }, v: unknown) => values.set(r.path, structuredClone(v)),
  } as unknown as Transaction;
  const record = (payment: typeof initial, promotional = true, current = { plan, subscription: 'sub-1' }) =>
    recordFounder(tx, db, payment, { promotional, current });
  return { book, record };
}

for (const plan of ['starter', 'gold', 'enterprise'] as const) {
  test('renovação preserva o contrato sem depender de novas vagas — ' + plan, async () => {
    const { record, book } = fixture(plan);
    assert.deepEqual(await record({ ...renewal, plan }, false), {
      result: 'renewed',
      priceCents: founderCents[plan],
    });
    assert.equal(summary(book(), who, undefined, 'sub-1').badge, plan);
    assert.equal(summary(book(), who, undefined, 'other').badge, null);
    assert.equal(summary(book(), who, undefined, '').badge, null);
    assert.equal(book().members.length, 1);
  });
}

test('troca encerra o vínculo original e impede reenvio de aprovação e renovação', async () => {
  const { record, book } = fixture();
  const next = { plan: 'gold' as const, subscription: 'sub-2' };
  await record({ ...initial, ...next, order: 'new' }, false);
  assert.equal(book().members[0].active, false);
  assert.equal(await record(initial, true, next), 'closed');
  assert.equal(await record(renewal, false, next), 'closed');
  assert.equal(await record({ ...renewal, ...next }, false, next), 'regular');
});

test('troca com mesmo ID não devolve o desconto ao retornar ao plano original', async () => {
  const { record, book } = fixture();
  await record({ ...initial, plan: 'gold', order: 'new' }, false);
  assert.equal(summary(book(), who, undefined, 'sub-1').badge, null);
  assert.equal(await record(renewal, true, { plan: 'gold', subscription: 'sub-1' }), 'mismatch');
  assert.equal(await record(initial), 'closed');
});

for (const event of ['subscription_canceled', 'refund', 'chargeback']) {
  test(event + ' sem oferta fecha a assinatura mesmo para eventos posteriores sem oferta', async () => {
    const { record, book } = fixture();
    await record({ ...renewal, event }, false);
    assert.equal(book().members[0].active, false);
    assert.equal(await record({ ...renewal, order: 'late' }, false), 'closed');
    assert.equal(await record(initial), 'closed');
  });
}

test('uma renovação de outra assinatura, plano ou sem confirmação não substitui o atual', async () => {
  const { record } = fixture();
  assert.equal(await record({ ...renewal, subscription: 'unknown' }, false), 'mismatch');
  assert.equal(await record({ ...renewal, plan: 'gold' }), 'mismatch');
  assert.equal(await record({ ...renewal, subscription: '' }), 'mismatch');
  assert.equal(
    decide(renewal.event, { product: { name: 'Starter' }, status: 'refused' }, 'starter').action,
    'ignore',
  );
});

test('alertas usam o total do cliente em centavos e não o líquido do vendedor', () => {
  assert.equal(priceAlert({ amount: 19.99, fees: 3.48 }, 'starter'), null);
  assert.equal(priceAlert({ amount: 20.98, charged_fees: '0.99' }, 'starter'), null);
  assert.equal(priceAlert({ amount: 49.49, charged_fees: '0.99' }, 'gold'), null);
  assert.equal(priceAlert({ amount: 494.99, charged_fees: '0.99' }, 'enterprise'), null);
  assert.equal(priceAlert({ amount: 99 }, 'starter')?.chargedCents, 9900);
  assert.equal(priceAlert({ amount: 20.98, fees: 0.99 }, 'starter')?.type, 'founder_price_mismatch');
  assert.equal(priceAlert({ amount: null }, 'gold')?.type, 'missing_amount');
  assert.equal(priceAlert({ amount: 19.99, currency: 'USD' }, 'starter')?.type, 'founder_price_mismatch');
});

test('renovação usa o preço gravado na adesão e não dá o benefício a outra conta', async () => {
  const { record, book } = fixture();
  book().members[0].priceCents = 1599;
  assert.deepEqual(await record(renewal, false), { result: 'renewed', priceCents: 1599 });
  assert.equal(await record({ ...renewal, who: identity('outra') }), 'mismatch');
  assert.equal(priceAlert({ amount: 15.99 }, 'starter', 1599), null);
});

test('reenvio de uma compra regular não substitui um plano mais recente', async () => {
  const { record } = fixture();
  const purchase = { ...initial, plan: 'gold' as const, subscription: 'sub-2', order: 'order-3' };
  assert.equal(await record(purchase, false), 'regular');
  assert.equal(await record(purchase, false, { plan: 'enterprise', subscription: 'sub-3' }), 'duplicate');
});
