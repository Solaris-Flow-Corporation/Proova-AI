import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { founderKeys, type Plan } from './cakto';

const LIMIT = 100;
const HOLD = 15 * 60_000;
const plans = Object.keys(founderKeys) as Plan[];
export function offers(env: Record<string, string | undefined> = process.env) {
  if (env.CAKTO_FOUNDERS_ENABLED !== 'true' || !env.CAKTO_WEBHOOK_SECRET?.trim()) return null;
  const ids = new Set<string>(), links = new Set<string>();
  const result = {} as Record<Plan, string>;
  for (const plan of plans) {
    const prefix = 'CAKTO_FOUNDER_' + founderKeys[plan];
    const id = env[prefix + '_ID']?.trim();
    const link = env[prefix + '_CHECKOUT']?.trim();
    if (!id || !link || ids.has(id) || /[,\s]/.test(id)) return null;
    let url: URL;
    try { url = new URL(link); } catch { return null; }
    if (url.origin !== 'https://pay.cakto.com.br' || url.username || url.password || url.pathname === '/' || links.has(url.pathname)) return null;
    if (plans.some(p => env['CAKTO_' + founderKeys[p] + '_IDS']?.split(',').some(v => v.trim() === id)
      || env['NEXT_PUBLIC_CHECKOUT_' + founderKeys[p]]?.split('?')[0] === url.origin + url.pathname)) return null;
    result[plan] = url.href;
    ids.add(id);
    links.add(url.pathname);
  }
  return result;
}

// Documento privado, limitado a 100 membros e reservas. Não é lido pelo SDK do navegador.
export const ledgerPath = 'billing_campaigns/founders_v1';
export const key = (value: string) => createHash('sha256').update(value).digest('hex');
export function identity(uid: string | null, email?: string | null) {
  return { uid: uid ? key(uid) : '', email: email ? key(email.trim().toLowerCase()) : '' };
}
type Identity = ReturnType<typeof identity>;
type Member = Identity & {plan: Plan; subscription: string; order: string; active: boolean};
type Hold = Identity & {until: number; plan: Plan};
export type Ledger = {members: Member[]; holds: Hold[]};
export function readLedger(data?: Partial<Ledger>, now = Date.now()): Ledger {
  return {members: data?.members || [], holds: (data?.holds || []).filter(h => h.until > now)};
}
const same = (a: Identity, b: Identity) => Boolean((a.uid && a.uid === b.uid) || (a.email && a.email === b.email));
export function summary(book: Ledger, who?: Identity, billingEmail?: string, subscription?: string) {
  const member = who && book.members.find(m => same(m, who) || (!m.uid && billingEmail && m.email === key(billingEmail.toLowerCase())));
  const count = book.members.length;
  const reserved = book.holds.some(h => who && same(h, who));
  const enabled = Boolean(offers()) && count < LIMIT && !member;
  return {count, enabled, available: enabled && (reserved || count + book.holds.length < LIMIT),
    badge: member?.active && (!subscription || !member.subscription || subscription === member.subscription) ? member.plan : null};
}
export function reserve(book: Ledger, who: Identity, plan: Plan, now = Date.now()) {
  if (!summary(book, who).available) return false;
  const hold = book.holds.find(h => same(h, who));
  if (hold) hold.plan = plan;
  else book.holds.push({...who, plan, until: now + HOLD});
  return true;
}

type Payment = {who: Identity; plan: Plan; order: string; subscription: string; event: string};
export function applyPayment(book: Ledger, payment: Payment) {
  const {who, plan, order, subscription, event} = payment;
  const previous = book.members.find(m => (subscription && m.subscription === subscription) || (order && m.order === order));
  if (event !== 'purchase_approved') {
    if (previous && event !== 'subscription_renewed') previous.active = false;
    return 'no_new_seat';
  }
  if (previous) return 'duplicate';
  if (!who.email && !who.uid) return 'review';
  if (book.members.some(m => same(m, who))) return 'returning';
  const held = book.holds.some(h => same(h, who) && h.plan === plan);
  if ((!offers() && !held) || book.members.length >= LIMIT) return 'review';
  book.holds = book.holds.filter(h => !same(h, who));
  book.members.push({...who, plan, order, subscription, active: true});
  return 'accepted';
}

// Serializa confirmação e alteração do plano. Eventos terminais impedem reativação por reenvio.
export async function recordFounder(tx: Transaction, db: Firestore, payment: Payment) {
  const campaign = db.doc(ledgerPath);
  const {order, subscription, event} = payment;
  const ids = [order && 'order:' + order, subscription && 'sub:' + subscription].filter(Boolean);
  if (!ids.length) throw new Error('Cakto sem identificador de pedido ou assinatura');
  const closed = ids.map(id => campaign.collection('closed').doc(key(id)));
  const [state, ...stops] = await tx.getAll(campaign, ...closed);
  const ending = ['refund','chargeback','subscription_canceled'].includes(event);
  if (!ending && stops.some(s => s.exists)) return 'closed';
  const book = readLedger(state.data());
  const result = applyPayment(book, payment);
  if (ending) for (const ref of closed) tx.set(ref, {event});
  if (ending || result === 'accepted') tx.set(campaign, book);
  return result;
}
