import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { syncBusinessesPlan } from '@/lib/business-plan-sync';

export const runtime = 'nodejs';

const PLANS = ['base', 'lead', 'starter', 'gold', 'enterprise', 'trial', 'expired'];

/** Admin muda o plano de um usuário. Passa pelo servidor para copiar o plano às empresas dele (ownerPlan/ownerLocked). */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(token)).uid; } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }
  const db = adminDb();
  if ((await db.doc(`users/${uid}`).get()).data()?.isAdmin !== true) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const target = String(body?.uid || '');
  const plan = String(body?.plan || '');
  if (!target || target.includes('/') || !PLANS.includes(plan)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  await db.doc(`users/${target}`).update({ membershipStatus: plan, planUpdatedAt: FieldValue.serverTimestamp() });
  await syncBusinessesPlan(target);
  return NextResponse.json({ ok: true });
}
