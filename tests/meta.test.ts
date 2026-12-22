import test from 'node:test';
import assert from 'node:assert/strict';
import { metaPurchase } from '../src/lib/meta-purchase';

test('Purchase exige consentimento recente, deduplica pedidos e preserva valor em reais', async t => {
  process.env.NEXT_PUBLIC_META_PIXEL_ID = '123';
  process.env.META_CAPI_ACCESS_TOKEN = 'private-token';
  process.env.META_TEST_EVENT_CODE = 'TEST123';
  let at = 0;
  const sent = new Set<string>();
  const db: any = { collection: () => ({ doc: (id: string) => ({
    get: async () => ({ data: () => ({ at }) }),
    create: async () => {
      if (sent.has(id)) throw {code: 6};
      sent.add(id);
    },
    delete: async () => sent.delete(id),
  }) }) };
  const api = t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const raw = String(init.body);
    assert.doesNotMatch(raw, /contato@|private-token|pedido-123/);
    const body = JSON.parse(raw);
    assert.equal(body.test_event_code, 'TEST123');
    assert.equal(body.data[0].event_name, 'Purchase');
    assert.deepEqual(body.data[0].custom_data, { currency: 'BRL', value: 19.99 });
    return Response.json({events_received: 1});
  });
  const run = (event = 'purchase_approved', amount = '19.99') =>
    metaPurchase(db, 'user', 'contato@example.org', event, {id:'pedido-123', amount});
  await run();
  at = Date.now();
  await run('subscription_renewed');
  await run('purchase_approved','0');
  assert.equal(api.mock.callCount(), 0);
  await Promise.all([run(),run()]);
  assert.equal(api.mock.callCount(), 1);
});
