import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { founderCents } from './founder-price';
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
type Member = Identity & {plan: Plan; subscription: string; order: string; active: boolean; priceCents?: number};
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
    badge: member?.active && member.subscription && (subscription === undefined || subscription === member.subscription) ? member.plan : null};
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
  if (!subscription || (!who.email && !who.uid)) return 'review';
  if (book.members.some(m => same(m, who))) return 'returning';
  const held = book.holds.some(h => same(h, who) && h.plan === plan);
  if ((!offers() && !held) || book.members.length >= LIMIT) return 'review';
  book.holds = book.holds.filter(h => !same(h, who));
  book.members.push({...who, plan, order, subscription, active: true, priceCents: founderCents[plan]});
  return 'accepted';
}

type Context = {
  promotional: boolean;
  current?: { plan: string; subscription: string };
};

export function closedRef(db: Firestore, id: string) {
  return db.doc(ledgerPath).collection('closed').doc(key(id));
}

// Uma compra substitui o vínculo anterior. A vaga histórica continua ocupada.
export function retirePrevious(tx: Transaction, db: Firestore, book: Ledger, who: Identity,
  previous: string, subscription: string, plan: Plan) {
  if (previous && previous !== subscription) tx.set(closedRef(db, 'sub:' + previous), {event:'replaced'});
  let changed = false;
  for (const m of book.members) {
    if (!m.active || !(same(m, who) || (previous && m.subscription === previous))) continue;
    if (m.subscription === subscription && m.plan === plan) continue;
    m.active = false;
    changed = true;
    if (m.order) tx.set(closedRef(db, 'order:' + m.order), {event:'replaced'});
    if (m.subscription && m.subscription !== subscription)
      tx.set(closedRef(db, 'sub:' + m.subscription), {event:'replaced'});
  }
  if (changed) tx.set(db.doc(ledgerPath), book);
}

// Toda oferta passa pelas mesmas travas, mesmo quando o evento omite data.offer.
export async function recordFounder(tx: Transaction, db: Firestore, payment: Payment,
  context: Context = {promotional: true}) {
  const campaign = db.doc(ledgerPath);
  const {order, subscription, event, plan, who} = payment;
  const {current, promotional} = context;
  const ending = ['refund','chargeback','subscription_canceled'].includes(event);
  const ids = [order && 'order:' + order, subscription && 'sub:' + subscription].filter(Boolean);
  if (!ids.length) return 'missing_id';
  const closed = ids.map(id => closedRef(db, id));
  const [state, ...stops] = await tx.getAll(campaign, ...closed);
  if (!ending && stops.some(s => s.exists)) return 'closed';
  const book = readLedger(state.data());
  const member = book.members.find(m => subscription ? m.subscription === subscription : m.order === order);

  if (ending) {
    for (const ref of closed) tx.set(ref, {event});
    if (member) {
      member.active = false;
      if (!subscription && member.subscription) tx.set(closedRef(db, 'sub:' + member.subscription), {event});
      tx.set(campaign, book);
    }
    return 'no_new_seat';
  }
  if (member && member.uid && who.uid && member.uid !== who.uid) return 'mismatch';
  if (event === 'subscription_renewed') {
    // Resgates antigos podem não ter o ID no perfil. Só recupera o vínculo
    // se o livro já associava a assinatura ativa à mesma conta e ao mesmo plano.
    const legacy = current && !current.subscription && member?.active && same(member, who) && member.plan === plan;
    if (!subscription || (current && ((!legacy && current.subscription !== subscription) || current.plan !== plan)))
      return 'mismatch';
    if (!order) return 'missing_id';
    const renewal = campaign.collection('orders').doc(key(order));
    if ((await tx.getAll(renewal))[0].exists) return 'duplicate';
    tx.set(renewal, {plan, subscription});
    if (member?.active && member.plan === plan) return {result: 'renewed', priceCents: member.priceCents ?? founderCents[plan]} as const;
    if (promotional && member) return 'closed';
    return promotional ? 'review' : 'regular';
  }
  if (event !== 'purchase_approved') return 'mismatch';
  if (!subscription && (promotional || current?.subscription)) return 'missing_id';
  if (member && order && member.order === order) return 'duplicate';
  if (member && !member.active && member.plan === plan && promotional) return 'closed';
  if (member && member.active && member.plan === plan && promotional) return 'duplicate';
  // Um reenvio da compra não pode substituir outra assinatura contratada depois.
  if (order) {
    const seen = campaign.collection('orders').doc(key(order));
    const [prior] = await tx.getAll(seen);
    if (prior.exists) return 'duplicate';
    tx.set(seen, {plan, subscription});
  }
  if (current) retirePrevious(tx, db, book, who, current.subscription, subscription, plan);
  if (!promotional) return 'regular';
  if (member) return 'returning';
  const result = applyPayment(book, payment);
  if (result === 'accepted') tx.set(campaign, book);
  return result;
}
