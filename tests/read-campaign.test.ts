import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCampaign } from '../src/lib/read-campaign';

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
