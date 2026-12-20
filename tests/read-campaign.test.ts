import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCampaign, readLandingCampaign } from '../src/lib/read-campaign';

const offer = {enabled:true, available:true, count:0, badge:null};

test('recupera falha de rede, resposta incompleta e erro da Vercel sem clique', async () => {
  let attempts = 0;
  const result = await readCampaign(null, true, new AbortController().signal, async (url, init) => {
    assert.equal(url, '/api/founders?catalog=1');
    assert.equal(init?.method ?? 'GET', 'GET');
    attempts++;
    if (attempts === 1) throw new TypeError('offline');
    if (attempts === 2) return Response.json({});
    if (attempts === 3) return new Response(null, {status:502});
    return Response.json(offer);
  }, [0,0,0]);
  assert.equal(attempts, 4);
  assert.deepEqual(result, offer);
});

test('aguarda o token e renova a sessão após 401', async () => {
  const calls: boolean[] = [];
  const user = {isAnonymous:false, async getIdToken(refresh = false) {
    calls.push(refresh);
    if (calls.length === 1) throw new Error('network');
    return refresh ? 'fresh' : 'old';
  }};
  const result = await readCampaign(user, true, new AbortController().signal, async (_, init) =>
    new Headers(init?.headers).get('Authorization') === 'Bearer fresh'
      ? Response.json(offer) : new Response(null,{status:401}), [0,0]);
  assert.deepEqual(calls, [false,false,true]);
  assert.deepEqual(result, offer);
});

test('não libera preço em falha persistente e respeita cancelamento', async () => {
  let attempts = 0;
  const controller = new AbortController();
  const failing = async () => { attempts++; return new Response(null,{status:503}); };
  await assert.rejects(readCampaign(null,false,controller.signal,failing,[0,0,0]));
  assert.equal(attempts,4);
  controller.abort();
  await assert.rejects(readCampaign(null,false,controller.signal,failing,[0]));
  assert.equal(attempts,4);
});

test('landing usa a consulta alternativa se o navegador bloquear a API', async () => {
  const result = await readLandingCampaign(new AbortController().signal, async () => offer, async () => {
    throw new TypeError('Failed to fetch');
  });
  assert.deepEqual(result, offer);
});

test('landing respeita campanha desativada, esgotada ou com vagas reservadas', async () => {
  let calls = 0;
  for (const state of [
    { enabled: false, available: false },
    { enabled: false, available: false, count: 100 },
    { enabled: true, available: false, count: 99 },
  ]) {
    const result = await readLandingCampaign(new AbortController().signal, async () => {
      calls++;
      return offer;
    }, async () => Response.json(state));
    assert.deepEqual(result, state);
  }
  assert.equal(calls, 0);
});

test('landing não converte falha nas duas consultas em preço normal', async () => {
  await assert.rejects(readLandingCampaign(new AbortController().signal, async () => {
    throw new Error('unavailable');
  }, async () => new Response(null, {status: 503})));
});
