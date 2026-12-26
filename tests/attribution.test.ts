import test from 'node:test';
import assert from 'node:assert/strict';
import { browserHandoff, getAttribution, paymentOrigin, checkoutUrl } from '../src/lib/attribution';
import { resolvePlan } from '../src/lib/billing/cakto';

function browser(url: string, referrer = '') {
  const entries = new Map<string, string>();
  const location = new URL(url, 'https://www.useproovaai.com.br');
  Object.assign(globalThis, {
    window: { location }, document: { referrer },
    localStorage: {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
      removeItem: (k: string) => entries.delete(k),
    },
  });
  return location;
}

test('direto → Instagram → cadastro → outro aparelho → checkout e renovação', () => {
  const page = browser('/');
  assert.equal(getAttribution()?.source, 'direto');
  page.search = '?utm_source=IG&utm_medium=direct&utm_campaign=pagou-gostou&utm_content=reel&utm_term=local&email=privado';
  const first = getAttribution();
  assert.equal(first?.source, 'instagram');
  page.href = 'https://www.useproovaai.com.br/signup?utm_source=whatsapp';
  const account = getAttribution();
  assert.deepEqual(account, first);
  browser('/pricing?utm_source=google');
  assert.equal(getAttribution()?.source, 'google');
  const url = checkoutUrl('https://pay.cakto.com.br/teste?coupon=xyz#p', account);
  assert.equal(url, 'https://pay.cakto.com.br/teste?coupon=xyz&utm_source=instagram&utm_medium=direct&utm_campaign=pagou-gostou&utm_content=reel&utm_term=local#p');
  assert.equal(resolvePlan({ checkoutUrl: url }, { CAKTO_STARTER_IDS: 'teste' }), 'starter');
  const sale = paymentOrigin(account, { utm_source: 'facebook' });
  assert.equal(sale?.source, 'instagram');
  assert.deepEqual(paymentOrigin(sale, {}), sale);
  assert.deepEqual(paymentOrigin(null, { checkoutUrl: url }), sale);
});

test('referrer do Instagram é reconhecido, páginas dos clientes e login OAuth não são canais', () => {
  browser('/c/empresa?utm_source=instagram');
  assert.equal(getAttribution(), null);
  browser('/pp/empresa?utm_source=instagram');
  assert.equal(getAttribution(), null);
  browser('/', 'https://l.instagram.com/?u=123');
  assert.equal(getAttribution()?.source, 'instagram');
  browser('/login', 'https://accounts.google.com/');
  assert.equal(getAttribution()?.source, 'direto');
});

test('atribuição antiga ou inválida não bloqueia um novo canal', () => {
  browser('/signup?utm_source=instagram');
  for (const raw of ['{', JSON.stringify({source:'google', landing:'/', firstSeenAt:'2001-01-01'})]) {
    localStorage.setItem('proova_attr_v1', raw);
    assert.equal(getAttribution()?.source, 'instagram');
  }
});

test('dados incompletos não impedem checkout nem inventam origem', () => {
  assert.equal(paymentOrigin(null, {}), null);
  assert.equal(paymentOrigin({}, {utm: {utm_source:'instagram'}})?.source, 'instagram');
  assert.equal(checkoutUrl('https://pay.cakto.com.br/teste', null), 'https://pay.cakto.com.br/teste');
  assert.equal(checkoutUrl('https://example.org/', {source:'ig'}), 'https://example.org/');
});

test('Instagram → cadastro → Chrome mantém a origem e não copia parâmetros privados', () => {
  const page = browser('/?utm_source=instagram&utm_medium=direct');
  getAttribution();
  page.href = 'https://www.useproovaai.com.br/signup?plan=starter&token=secret';
  const link = browserHandoff();
  assert.equal(link, 'https://www.useproovaai.com.br/signup?plan=starter&utm_source=instagram&utm_medium=direct');
  browser(link);
  assert.equal(getAttribution()?.source, 'instagram');
});

import { markQr, QR_PATH } from '../src/lib/attribution';

test('QR → download → cadastro → checkout → compra preserva UTMs sem expor o funil', () => {
  const page = browser(QR_PATH + '?utm_source=google&utm_campaign=qr&utm_term=cafe&utm_content=video&utm_medium=cpc');
  markQr('qr_generate');
  markQr('qr_download');
  markQr('qr_generate');
  page.pathname = '/signup';
  page.search = '';
  const account = getAttribution()!;
  assert.equal(account.landing, QR_PATH);
  assert.equal(account.qr?.generated,true);
  assert.equal(account.qr?.downloaded,true);
  assert.ok(account.qr?.downloadDay);
  const url = checkoutUrl('https://pay.cakto.com.br/test',account);
  assert.equal(url,'https://pay.cakto.com.br/test?utm_source=google&utm_medium=cpc&utm_campaign=qr&utm_content=video&utm_term=cafe');
  const paid = paymentOrigin(account,{});
  assert.deepEqual(paymentOrigin(paid,{}),paid);
  assert.deepEqual(paid && 'qr' in paid && paid.qr,account.qr);
  browser(browserHandoff());
  assert.deepEqual(getAttribution()?.qr,account.qr);
  assert.equal(getAttribution()?.landing,QR_PATH);
});

test('gerador assistido mantém primeiro canal e identifica clique Google sem guardar o ID', () => {
  const page = browser('/?utm_source=ig');
  getAttribution();
  page.pathname = QR_PATH;
  page.search = '?utm_source=google';
  assert.equal(getAttribution()?.source,'instagram');
  assert.equal(getAttribution()?.qr?.downloaded,false);
  browser(QR_PATH+'?gclid=private');
  assert.equal(getAttribution()?.medium,'cpc');
  assert.equal(JSON.stringify(getAttribution()).includes('private'),false);
});
