import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isEligiblePlan, startSyncForBusiness } from '@/lib/reviews/sync';
import { ownedBusiness } from '@/lib/owner-business';
import { nextSearchAt } from '@/lib/reviews/refresh-window';

export async function GET(req: Request) {
  return handleRefresh(req, true);
}

export async function POST(req: Request) {
  return handleRefresh(req, false);
}

/** "Atualizar agora": o dono logado pede uma busca imediata (com intervalo mínimo). */
async function handleRefresh(req: Request, statusOnly: boolean) {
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
  if (statusOnly) reqBiz = new URL(req.url).searchParams.get("businessId");
  else try { const b = await req.json(); reqBiz = typeof b?.businessId === 'string' ? b.businessId : null; } catch {}
  const owned = await ownedBusiness(uid, userDoc, reqBiz);
  if (!owned) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const user = owned.data;
  if (!isEligiblePlan(user.ownerPlan)) return NextResponse.json({ error: 'plan' }, { status: 403 });
  if (user.isDemo === true) return NextResponse.json({ ok: true, demo: true });
  if (!user.googlePlaceId) return NextResponse.json({ error: 'no_place' }, { status: 400 });

  try {
    const result = statusOnly
      ? { started: false, lastAt: user.lastReviewSyncAt?.toMillis?.() ?? 0 }
      : await startSyncForBusiness(owned.id, user.googlePlaceId, !user.reviewsBackfilled, 'manual');
    const now = Date.now();
    const nextAt = nextSearchAt(result.lastAt, 'manual');
    const timing = { lastAt: result.lastAt, nextAt, now };
    if (!statusOnly && !result.started) {
      const retryInSeconds = Math.max(1, Math.ceil((nextAt - now) / 1000));
      return NextResponse.json({ error: 'cooldown', ...timing, retryInSeconds },
        { status: 429, headers: { 'Retry-After': String(retryInSeconds) } });
    }
    return NextResponse.json({ ok: true, ...timing }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    console.error('[reviews refresh]', (e as Error).message);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
