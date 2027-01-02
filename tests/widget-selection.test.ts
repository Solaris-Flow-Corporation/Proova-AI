import { test } from 'node:test';
import assert from 'node:assert/strict';
import { widgetSelection } from '../src/lib/widget-selection';

const a = { id: 'a', status: 'approved' };
const b = { id: 'b', status: 'approved' };
const hidden = { id: 'hidden', status: 'pending' };

test('mural vazio, inválido ou sem itens disponíveis nunca publica outros aprovados', () => {
  for (const ids of [undefined, null, [], 'abc', [null, 42, ' '], ['hidden', 'deleted']]) {
    assert.deepEqual(widgetSelection(ids, [a, b, hidden]), []);
  }
});

test('mural mantém a ordem da seleção sem duplicar itens nem incluir pendentes', () => {
  assert.deepEqual(widgetSelection(['b', 'hidden', 'b', 'a'], [a, b, hidden]), [b, a]);
});

test('remoções e mudanças de aprovação liberam vagas na seleção salva', () => {
  const ids = ['a', 'b'];
  assert.deepEqual(widgetSelection(ids, [a, b]), [a, b]);
  const saved = widgetSelection(ids, [a, { ...b, status: 'rejected' }]).map(row => row.id);
  assert.deepEqual(saved, ['a']);
  assert.deepEqual(widgetSelection(saved, [b]), []);
});
