import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isEligiblePlan, startSyncForBusiness } from '@/lib/reviews/sync';
import { ownedBusiness } from '@/lib/owner-business';

const COOLDOWN_MS = 5 * 60 * 60 * 1000;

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

  // A rotina automática usa lastReviewSyncAt. Só a busca manual reserva esta janela.
  const db = adminDb();
  const ref = db.doc(`rate_limits/manual_reviews_${owned.id}`);
  if (statusOnly) {
    const nextAt = (await ref.get()).data()?.nextAt ?? 0;
    return NextResponse.json({ nextAt, now: Date.now() }, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  // Reservar antes de chamar a Apify impede duas cobranças em acessos simultâneos.
  const slot = await db.runTransaction(async tx => {
    const last = (await tx.get(ref)).data()?.nextAt ?? 0;
    const now = Date.now();
    if (last > now) return { reserved: false, nextAt: last };
    const nextAt = now + COOLDOWN_MS;
    tx.set(ref, { nextAt, expireAt: new Date(nextAt) });
    return { reserved: true, nextAt };
  });
  const { nextAt } = slot;
  if (!slot.reserved) {
    const now = Date.now();
    const retryInSeconds = Math.max(1, Math.ceil((nextAt - now) / 1000));
    return NextResponse.json({ error: 'cooldown', nextAt, now, retryInSeconds },
      { status: 429, headers: { 'Retry-After': String(retryInSeconds) } });
  }

  try {
    await startSyncForBusiness(owned.id, user.googlePlaceId, !user.reviewsBackfilled);
    return NextResponse.json({ ok: true, nextAt, now: Date.now() });
  } catch (e) {
    console.error('[reviews refresh]', (e as Error).message);
    await db.runTransaction(async tx => {
      if ((await tx.get(ref)).data()?.nextAt === nextAt) tx.delete(ref);
    });
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
