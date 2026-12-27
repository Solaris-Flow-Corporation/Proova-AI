import test from 'node:test';
import assert from 'node:assert/strict';
import { placeSignature, shortCodes, shortDestination, verifiedName } from '../src/app/gerador-qr-code-google/short-link';

const review = 'https://search.google.com/local/writereview?placeid=ChIJ1234567890';

test('gera endereços curtos e estáveis para nomes, inclusive acentos e pontuação', () => {
  const codes = shortCodes(review, ' Café & Pão - Recife! ');
  assert.equal(codes[0], 'cafe-pao-recife');
  assert.deepEqual(codes, shortCodes(review, 'Café Pão Recife'));
  assert.notEqual(codes[1], shortCodes(review + '2', 'Café Pão Recife')[1]);
  for (const code of shortCodes(review, 'Empresa muito comprida '.repeat(4))) {
    assert.ok(code.length <= 30);
    assert.match(code, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  }
});

test('sem nome usa código estável sem expor a URL na rota', () => {
  const url = 'https://maps.app.goo.gl/AbcdEf?g_st=ic';
  const [code] = shortCodes(url);
  assert.match(code, /^[a-f0-9]{8}$/);
  assert.equal(code, shortCodes(url, '✨')[0]);
  assert.equal(shortDestination(url), url);
  assert.equal(shortDestination(review), review);
});

test('rejeita links externos, parâmetros de desvio e dados inválidos na criação e na leitura', () => {
  for (const value of [
    undefined, {}, 123, '/r/teste', 'https://google.com.evil.example/maps/place/cafe',
    'https://maps.app.goo.gl/abc?link=https://example.com',
    'https://maps.app.goo.gl/abc?ofl=https://example.com',
    review + '&Redirect_URI=https://example.com',
    'https://www.google.com/maps/place/' + 'ã'.repeat(400),
  ]) assert.equal(shortDestination(value), null);
});

test('o nome da empresa só pode ser reservado com o destino retornado pela busca', () => {
  const previous = process.env.GOOGLE_MAPS_API_KEY;
  try {
    process.env.GOOGLE_MAPS_API_KEY = 'teste-local';
    const signature = placeSignature(review, 'Café');
    assert.equal(verifiedName(review, 'Café', signature), 'Café');
    assert.equal(verifiedName(review, 'Outra empresa', signature), undefined);
    assert.equal(verifiedName(review + '2', 'Café', signature), undefined);
    assert.equal(verifiedName(review, 'Café', undefined), undefined);
    delete process.env.GOOGLE_MAPS_API_KEY;
    assert.equal(verifiedName(review, 'Café', signature), undefined);
  } finally {
    if (previous === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = previous;
  }
});
