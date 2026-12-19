import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validLocation, needsInitialSetup } from '../src/lib/initial-setup';

test('a criação não encerra a configuração, inclusive ao recarregar', () => {
  assert.ok(needsInitialSetup(null, 0));
  assert.ok(needsInitialSetup({ initialSetupPending: true, city: 'Fortaleza' }, 1));
  assert.equal(needsInitialSetup({ initialSetupPending: false, onboardingDone: false }, 1), false);
});

test('retoma cadastro antigo incompleto sem bloquear empresas em uso', () => {
  assert.ok(needsInitialSetup({ onboardingDone: false }, 1));
  for (const business of [{ city: 'São Paulo' }, { testimonialsCount: 1 }, { onboardingDone: true }]) {
    assert.equal(needsInitialSetup({ onboardingDone: false, ...business }, 1), false);
  }
  assert.equal(needsInitialSetup({ onboardingDone: false }, 2), false);
});

test('exige cidade e UF válida antes de concluir', () => {
  assert.ok(validLocation(' São Luís ', 'ma'));
  assert.ok(validLocation('Brasília', 'DF'));
  assert.equal(validLocation(' ', 'SP'), false);
  assert.equal(validLocation('Recife', 'XX'), false);
  assert.equal(validLocation('A'.repeat(81), 'SP'), false);
});
