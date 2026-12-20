import { publicCampaign } from '@/app/actions/public-campaign';
import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { identity, ledgerPath, offers, readLedger, reserve, summary } from '@/lib/billing/founders';
import { founderKeys, type Plan } from '@/lib/billing/cakto';

export const dynamic = 'force-dynamic';
const reply = (value: unknown, status = 200) => NextResponse.json(value, {
  status, headers: {'Cache-Control': 'private, no-store'},
});
async function account(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const user = await adminAuth().verifyIdToken(token).catch(() => null);
  if (!user?.email || user.firebase.sign_in_provider === 'anonymous') return null;
  const profile = await adminDb().doc('users/' + user.uid).get();
  if (!profile.exists) return null;
  return {who: identity(user.uid, user.email), billingEmail: profile.get('billingEmail') as string | undefined,
    status: profile.get('membershipStatus'), subscription: String(profile.get('caktoSubscriptionId') || '')};
}

export async function GET(req: Request) {
  try {
    // Preços públicos de uma conta sem plano não dependem do Admin SDK com campanha desligada.
    if (new URL(req.url).searchParams.get('catalog') === '1' && !offers()) {
      return reply({enabled:false, available:false, badge:null});
    }
    const person = await account(req);
    if (req.headers.has('authorization') && !person) return reply({error:'login'},401);
    if (!person) return reply(await publicCampaign());
    const book = readLedger((await adminDb().doc(ledgerPath).get()).data());
    const state = summary(book, person.who, person.billingEmail, person.subscription);
    if (state.badge !== person.status) state.badge = null;
    return reply(state);
  } catch { return reply({error:'unavailable'}, 503); }
}

export async function POST(req: Request) {
  try {
    const person = await account(req);
    if (!person) return reply({error:'login'}, 401);
    const body = await req.json().catch(() => null);
    if (typeof body?.plan !== 'string' || !Object.prototype.hasOwnProperty.call(founderKeys, body.plan)) return reply({error:'plan'}, 400);
    const plan = body.plan as Plan;
    const urls = offers();
    if (!urls) return reply({error:'closed'}, 409);
    const db = adminDb();
    const ref = db.doc(ledgerPath);
    const ok = await db.runTransaction(async tx => {
      const book = readLedger((await tx.get(ref)).data());
      if (!summary(book, person.who, person.billingEmail).available || !reserve(book, person.who, plan)) return false;
      tx.set(ref, book);
      return true;
    });
    return ok ? reply({url: urls[plan]}) : reply({error:'closed'}, 409);
  } catch { return reply({error:'unavailable'}, 503); }
}
