import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPayment, identity, offers, readLedger, reserve, summary, recordFounder } from '../src/lib/billing/founders';
import { decide, resolvePlan, type Plan } from '../src/lib/billing/cakto';

const config = {
  CAKTO_WEBHOOK_SECRET:'test', CAKTO_FOUNDERS_ENABLED:'true',
  CAKTO_FOUNDER_STARTER_ID:'start', CAKTO_FOUNDER_MONTHLY_ID:'month', CAKTO_FOUNDER_YEARLY_ID:'year',
  CAKTO_FOUNDER_STARTER_CHECKOUT:'https://pay.cakto.com.br/test-start',
  CAKTO_FOUNDER_MONTHLY_CHECKOUT:'https://pay.cakto.com.br/test-month',
  CAKTO_FOUNDER_YEARLY_CHECKOUT:'https://pay.cakto.com.br/test-year',
};
function payment(n:number,plan:Plan='starter') {
  return {who:identity('u'+n,'test'+n+'@example.org'), order:'o'+n, subscription:'s'+n, event:'purchase_approved',plan};
}

test('configuração incompleta, duplicada, desativada ou host incorreto mantém preços normais',()=>{
  assert.ok(offers(config));
  for (const k of Object.keys(config)) assert.equal(offers({...config,[k]:''}),null);
  assert.equal(offers({...config,CAKTO_FOUNDER_MONTHLY_ID:'start'}),null);
  assert.equal(offers({...config,CAKTO_FOUNDER_MONTHLY_CHECKOUT:'https://example.org/test'}),null);
  assert.equal(offers({...config,CAKTO_FOUNDERS_ENABLED:'false'}),null);
});
test('oferta prevalece sobre produto compartilhado e compra não paga é ignorada',()=>{
  const env = {...config,CAKTO_STARTER_IDS:'regular'};
  const data = {product:{id:'regular'},offer:{id:'year'}};
  assert.equal(resolvePlan(data,env),'enterprise');
  assert.equal(resolvePlan({product:data.product},env),'starter');
  assert.equal(decide('purchase_approved',data,undefined,env).action,'ignore');
  assert.equal(decide('purchase_approved',{...data,status:'paid'},undefined,env).action,'activate');
});
test('vagas compartilhadas, expiração, reenvio, renovação e cancelamento',()=>{
  const previous = process.env;
  process.env = {NODE_ENV: 'test', ...config};
  try {
    const book = readLedger();
    for(let i=0;i<99;i++) assert.equal(applyPayment(book,payment(i,i%2?'starter':'gold')),'accepted');
    const last = payment(99,'enterprise');
    assert.ok(reserve(book,last.who,last.plan,0));
    assert.ok(reserve(book,last.who,last.plan,10));
    assert.equal(book.holds.length,1);
    assert.equal(summary(book).count,99);
    assert.equal(reserve(book,payment(100).who,'starter'),false);
    assert.ok(summary(readLedger(book,900001)).available);
    assert.equal(applyPayment(book,last),'accepted');
    assert.equal(applyPayment(book,last),'duplicate');
    assert.equal(applyPayment(book,{...last,event:'subscription_renewed'}),'no_new_seat');
    assert.equal(applyPayment(book,payment(100)),'review');
    assert.equal(summary(book,last.who).badge,'enterprise');
    applyPayment(book,{...last,event:'refund'});
    assert.equal(summary(book,last.who).badge,null);
    assert.equal(applyPayment(book,{...payment(101),who:last.who}),'returning');
    assert.equal(summary(book).count,100);
    assert.equal(summary(book).enabled,false);
  } finally { process.env = previous; }
});
test('cancelamento anterior ao webhook de aprovação impede reativação',async()=>{
  const values = new Map();
  const ref = (id:string):any => ({id,collection:()=>({doc:ref})});
  const db:any = {doc:ref};
  const tx:any = {getAll:(...refs:any[])=>refs.map(r=>({exists:values.has(r.id),data:()=>values.get(r.id)})),
    set:(r:any,v:any)=>values.set(r.id,v)};
  await recordFounder(tx,db,{...payment(1),event:'subscription_canceled'});
  assert.equal(await recordFounder(tx,db,payment(1)),'closed');
  assert.equal(await recordFounder(tx,db,{...payment(1),order:'renewal',event:'subscription_renewed'}),'closed');
});
