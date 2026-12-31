import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidePlan } from '../src/lib/billing/cakto';
import { daysUntilRenewal, paymentDate, renewalDate } from '../src/lib/billing/renewal';

for (const event of ['purchase_approved', 'subscription_renewed']) {
  test(event + ' só ativa com confirmação de pagamento', () => {
    for (const status of ['authorized', 'approved', 'pending', 'refused', 'refunded', null, undefined]) {
      assert.equal(decidePlan(event, { status }, 'starter', 'starter').action, 'ignore');
    }
    assert.equal(decidePlan(event, { status: 'paid' }, 'starter', 'starter').action, 'activate');
  });
}
const date = (iso: string) => ({ toMillis: () => Date.parse(iso + 'T12:00:00-03:00') });
for (const [membershipStatus, from, to] of [
  ['starter', '2025-01-31', '2025-02-28'],
  ['gold', '2024-01-31', '2024-02-29'],
  ['enterprise', '2024-02-29', '2025-02-28'],
  ['enterprise', '2026-12-31', '2027-12-31'],
]) {
  test('ciclo ' + membershipStatus + ' a partir de ' + from, () => {
    assert.deepEqual(renewalDate({ membershipStatus, planPaidAt: date(from) }), {
      ms: date(to).toMillis(),
      estimated: true,
    });
  });
}
test('data da Cakto prevalece e o dia sem horário permanece no Brasil', () => {
  const ms = date('2027-04-01').toMillis();
  assert.equal(paymentDate('2027-04-01'), ms);
  assert.equal(paymentDate('inválida'), null);
  assert.deepEqual(
    renewalDate({
      membershipStatus: 'enterprise',
      planRenewsAt: date('2027-04-01'),
      planPaidAt: date('2026-03-30'),
    }),
    { ms, estimated: false },
  );
  assert.equal(renewalDate({ membershipStatus: 'enterprise' }), null);
});

test('lembrete usa dias de calendário de Brasília', () => {
  const at = Date.parse('2027-01-01T23:58:00-03:00');
  assert.equal(daysUntilRenewal(at + 60000, at), 0);
  assert.equal(daysUntilRenewal(at + 180000, at), 1);
});
