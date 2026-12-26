import test from 'node:test';
import assert from 'node:assert/strict';
import { googleLink } from '../src/app/gerador-qr-code-google/google-link';

test('preserva os destinos de avaliação e compartilhamento do Maps', () => {
  for (const path of [
    'g.page/r/abc_123/review', 'maps.app.goo.gl/abc123?g_st=ic',
    'search.google.com/local/writereview?placeid=ChI1234',
    'www.google.com.br/maps/place/Cafe', 'maps.google.com/?cid=123',
  ]) assert.equal(googleLink(path), 'https://' + path);
});

test('recusa destinos externos, redirecionadores e URLs incompletas', () => {
  for (const text of [
    'Café Central', 'https://google.com.evil.org/maps/place/abc',
    'https://maps.app.goo.gl@evil.org/abc','javascript:alert(1)',
    'https://google.com/url?q=https://example.com','g.page/r/', 'https://maps.app.goo.gl/',
    'https://google.com/maps/place/shop?redirect=https://example.com',
  ]) assert.equal(googleLink(text), null);
});
