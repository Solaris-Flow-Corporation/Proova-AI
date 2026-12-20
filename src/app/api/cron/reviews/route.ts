import { nextSearchAt } from '@/lib/reviews/refresh-window';
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { AUTO_FETCH_PLANS } from '@/lib/reviews/types';
import { safeEqual, startSyncForBusiness, purgeExpiredReviews } from '@/lib/reviews/sync';
import { Timestamp } from 'firebase-admin/firestore';

export const maxDuration = 60;

/** Chamado pela Vercel às 11h UTC e por agendador externo nas demais horas (Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  const t0 = Date.now();
  const auth = req.headers.get('authorization') || '';
  if (!safeEqual(auth.replace(/^Bearer /, ''), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const snap = await adminDb().collection('businesses').where('ownerPlan', 'in', [...AUTO_FETCH_PLANS])
    .select('googlePlaceId', 'ownerLocked', 'isDemo', 'lastReviewSyncAt', 'reviewsBackfilled').get();
  let started = 0, failed = 0, skipped = 0;
  // Quem está há mais tempo sem atualizar vai primeiro (se o tempo acabar, o resto fica para o próximo ciclo).
  const queue = snap.docs
    .filter((d) => !!d.data().googlePlaceId && d.data().ownerLocked !== true && d.data().isDemo !== true)
    .filter((d) => {
      const last = d.data().lastReviewSyncAt?.toMillis?.() ?? 0;
      if (Date.now() < nextSearchAt(last, 'automatic')) { skipped++; return false; }
      return true;
    })
    .sort((a, b) => (a.data().lastReviewSyncAt?.toMillis?.() ?? 0) - (b.data().lastReviewSyncAt?.toMillis?.() ?? 0));

  const CONCURRENCY = 6;
  for (let i = 0; i < queue.length; i += CONCURRENCY) {
    await Promise.all(queue.slice(i, i + CONCURRENCY).map(async (doc) => {
      const u = doc.data();
      try {
        const result = await startSyncForBusiness(doc.id, u.googlePlaceId, !u.reviewsBackfilled, 'automatic');
        if (result.started) started++;
        else skipped++;
      } catch (e) {
        failed++;
        console.error('[cron reviews]', doc.id, (e as Error).message);
      }
    }));
  }

  // A limpeza continua diária, às 11h UTC, para evitar 24 varreduras de retenção.
  if (new Date(t0).getUTCHours() !== 11) {
    return NextResponse.json({ ok: true, started, failed, skipped, purged: 0 });
  }

  // Retenção: apaga avaliações do Google com mais de 30 dias (de qualquer empresa que já sincronizou, mesmo sem plano ativo agora).
  let purged = 0;
  try {
    const everSynced = await adminDb().collection('businesses').where('lastReviewSyncAt', '>', Timestamp.fromMillis(0)).select().get();
    for (let i = 0; i < everSynced.docs.length; i += 10) {
      if (Date.now() - t0 > 50_000) break; // sobra tempo para o resto no dia seguinte
      const counts = await Promise.all(everSynced.docs.slice(i, i + 10).map((d) => purgeExpiredReviews(d.id).catch((e) => { console.error('[cron purge]', d.id, (e as Error).message); return 0; })));
      purged += counts.reduce((a, b) => a + b, 0);
    }
  } catch (e) {
    console.error('[cron purge] falhou:', (e as Error).message);
  }
  return NextResponse.json({ ok: true, started, failed, skipped, purged });
}
