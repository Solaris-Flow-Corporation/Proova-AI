import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBrWhatsapp, maskBrPhone, normalizeBrWhatsapp, whatsappLink } from '../src/lib/whatsapp';

test('digitação progressiva do celular com o nono dígito separado', () => {
  let value = '';
  const steps = ['(8', '(83', '(83) 9', '(83) 9 1', '(83) 9 12', '(83) 9 123',
    '(83) 9 1234', '(83) 9 1234-5', '(83) 9 1234-56', '(83) 9 1234-567', '(83) 9 1234-5678'];
  for (const [i, digit] of [...'83912345678'].entries()) {
    value = maskBrPhone(value + digit);
    assert.equal(value, steps[i]);
  }
  assert.equal(maskBrPhone(value + '9'), value);
  assert.equal(maskBrPhone(''), '');
});

test('colar com DDI, reabrir e salvar mantém o mesmo número e link', () => {
  for (const raw of ['+55 (83) 99999-9999', '5583999999999', '(83) 9 9999-9999', '83999999999']) {
    assert.equal(maskBrPhone(raw), '(83) 9 9999-9999');
    assert.equal(formatBrWhatsapp(raw), '(83) 9 9999-9999');
    const saved = normalizeBrWhatsapp(maskBrPhone(raw));
    assert.equal(saved, '5583999999999');
    assert.equal(whatsappLink(saved!), 'https://wa.me/5583999999999');
  }
});

test('distingue o DDD 55 do DDI e mantém o formato de telefones fixos', () => {
  assert.equal(formatBrWhatsapp('55912345678'), '(55) 9 1234-5678');
  assert.equal(maskBrPhone('+55 55 91234-5678'), '(55) 9 1234-5678');
  assert.equal(formatBrWhatsapp('558332123456'), '(83) 3212-3456');
  assert.equal(normalizeBrWhatsapp('(83) 3212-3456'), '558332123456');
  assert.equal(normalizeBrWhatsapp('(83) 9 1234'), null);
});
