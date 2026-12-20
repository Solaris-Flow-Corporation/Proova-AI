import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPrices } from '../src/lib/plan-prices';
import { readCampaign, readLandingCampaign } from '../src/lib/read-campaign';

const active = { enabled: true, available: true, count: 1, badge: null };
const inactive = { enabled: false, available: false };

test('landing e planos consultam o mesmo catálogo e exibem as três ofertas', async () => {
  const urls: string[] = [];
  const fetchCatalog: typeof fetch = async url => {
    urls.push(String(url));
    return Response.json(active);
  };
  const signal = new AbortController().signal;
  const landing = await readLandingCampaign(signal, async () => assert.fail('consulta desnecessária'), fetchCatalog);
  const plans = await readCampaign({isAnonymous:false, getIdToken:async () => 'test'}, true, signal, fetchCatalog);
  assert.deepEqual(urls, ['/api/founders?catalog=1', '/api/founders?catalog=1']);
  assert.deepEqual(planPrices(landing), planPrices(plans));
  assert.deepEqual(planPrices(landing), {
    promo: true,
    starter: { price: 'R$ 19,99', original: 'R$ 24,99', discount: 20 },
    monthly: { price: 'R$ 49,49', original: 'R$ 89,99', discount: 45 },
    yearly: { price: 'R$ 494,99', original: 'R$ 899,99', discount: 45 },
  });
});

test('sem oferta disponível, só exibe valores regulares e não risca preços', () => {
  for (const state of [inactive, { ...active, available: false }, { ...inactive, count: 100 }]) {
    assert.deepEqual(planPrices(state), {
      promo: false,
      starter: { price: 'R$ 24,99', original: null, discount: 0 },
      monthly: { price: 'R$ 89,99', original: null, discount: 0 },
      yearly: { price: 'R$ 899,99', original: null, discount: 0 },
    });
  }
});

test('o preço de quem já é fundador vale só para a assinatura atual', () => {
  const prices = planPrices({ ...inactive, badge: 'gold' });
  assert.equal(prices?.monthly.price, 'R$ 49,49');
  assert.equal(prices?.starter.original, null);
  assert.equal(prices?.yearly.original, null);
  assert.equal(prices?.promo, false);
});

test('enquanto aguarda confirmação ou em caso de erro não anuncia um preço', () => {
  assert.equal(planPrices(null), null);
  assert.equal(planPrices({ ...inactive, error: true }), null);
});
