import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dashboardEntry, firstSubscription, plansBack, paymentReturn, showWelcome } from '../src/lib/dashboard-entry';

test('primeira assinatura sem menu e sem flash durante a leitura do perfil', () => {
  assert.ok(firstSubscription(null));
  assert.ok(firstSubscription({membershipStatus:'base'}));
  for (const status of ['starter','gold','enterprise','expired']) {
    assert.equal(firstSubscription({membershipStatus:status}),false);
  }
});

test('voltar e abrir o painel normalmente não disparam o tour', () => {
  const back = new URL(plansBack, 'https://example.org');
  assert.equal(back.pathname,'/dash');
  assert.equal(dashboardEntry(back.search),'plans');
  for (const search of [back.search, '', '?origem=planos&pago=1']) {
    for (const status of ['base','starter','gold','enterprise']) {
      assert.equal(showWelcome(dashboardEntry(search),status,false),false);
    }
  }
});

test('retorno do pagamento aguarda plano ativo e não repete tour concluído', () => {
  const entry = dashboardEntry(new URL(paymentReturn, 'https://example.org').search);
  for (const status of [undefined,'base','trial','expired','pilot']) {
    assert.equal(showWelcome(entry,status,false),false);
  }
  for (const status of ['starter','gold','enterprise']) {
    assert.ok(showWelcome(entry,status,false));
    assert.equal(showWelcome(entry,status,true),false);
  }
});
