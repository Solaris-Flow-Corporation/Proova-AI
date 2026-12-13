import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isEligiblePlan, startSyncForBusiness } from '@/lib/reviews/sync';
import { ownedBusiness } from '@/lib/owner-business';

const COOLDOWN_MS = 15 * 60 * 1000;

/** "Atualizar agora": o dono logado pede uma busca imediata (com intervalo mínimo). */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Configuração do servidor (chave do Firebase) separada de token inválido, para o erro real aparecer nos logs.
  let auth: ReturnType<typeof adminAuth>;
  try { auth = adminAuth(); }
  catch (e) {
    console.error('[reviews refresh] firebase-admin mal configurado:', (e as Error).message);
    return NextResponse.json({ error: 'server_config' }, { status: 500 });
  }
  let uid: string;
  try { uid = (await auth.verifyIdToken(token)).uid; }
  catch (e) {
    console.error('[reviews refresh] token recusado:', (e as any)?.code, (e as Error).message);
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const userDoc = (await adminDb().doc(`users/${uid}`).get()).data();
  let reqBiz: string | null = null;
  try { const b = await req.json(); reqBiz = typeof b?.businessId === 'string' ? b.businessId : null; } catch {}
  const owned = await ownedBusiness(uid, userDoc, reqBiz);
  if (!owned) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const user = owned.data;
  if (!isEligiblePlan(user.ownerPlan)) return NextResponse.json({ error: 'plan' }, { status: 403 });
  if (user.isDemo === true) return NextResponse.json({ ok: true, demo: true });
  if (!user.googlePlaceId) return NextResponse.json({ error: 'no_place' }, { status: 400 });

  const last = user.lastReviewSyncAt?.toMillis?.() ?? 0;
  const wait = COOLDOWN_MS - (Date.now() - last);
  if (wait > 0) return NextResponse.json({ error: 'cooldown', retryInSeconds: Math.ceil(wait / 1000) }, { status: 429 });

  try {
    await startSyncForBusiness(owned.id, user.googlePlaceId, !user.reviewsBackfilled);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[reviews refresh]', (e as Error).message);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
