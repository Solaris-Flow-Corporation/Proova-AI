import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, founderKeys } from '../src/lib/billing/cakto';
import { paymentOrigin, QR_PATH } from '../src/lib/attribution';

// Contrato do simulador do painel. Exercita as regras sem chamar a rota de pagamento.
for (const plan of ['starter','gold','enterprise'] as const) {
  test('simulação QR preserva origem e decisões de cobrança para ' + plan, () => {
    const account = {source:'google', medium:'cpc', campaign:'teste-qr', landing:QR_PATH,
      qr:{generated:true,downloaded:true,downloadDay:'2025-01-01'}};
    const env = {['CAKTO_'+founderKeys[plan]+'_IDS']:'sim-'+plan};
    const data = {product:{id:'sim-'+plan},status:'paid',utm_source:'outro'};
    const origin = paymentOrigin(account,data);
    assert.deepEqual(origin,{...account,content:null,term:null});
    assert.deepEqual(paymentOrigin(origin,data),origin);
    assert.equal(decide('purchase_approved',{...data,status:'pending'},'base',env).action,'ignore');
    for (const event of ['purchase_approved','subscription_renewed']) {
      assert.deepEqual(decide(event,data,event==='purchase_approved'?'base':plan,env),{action:'activate',plan});
    }
    for (const event of ['refund','subscription_canceled']) {
      assert.deepEqual(decide(event,data,plan,env),{action:'deactivate',plan});
    }
  });
}
