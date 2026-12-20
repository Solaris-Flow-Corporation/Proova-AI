import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { nextSearchAt } from '../src/lib/reviews/refresh-window';

test('a mesma busca inicia os dois intervalos por empresa', () => {
  const last = Date.parse('2026-12-20T08:00:00-03:00');
  assert.equal(nextSearchAt(last, 'manual'), Date.parse('2026-12-20T13:00:00-03:00'));
  assert.equal(nextSearchAt(last, 'automatic'), Date.parse('2026-12-20T20:00:00-03:00'));
  assert.equal(nextSearchAt(0, 'manual'), 0);
  assert.equal(nextSearchAt(0, 'automatic'), 0);
});
