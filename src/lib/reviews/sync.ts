import { eligible, REVIEW_QUEUE, scheduledAt } from './queue';
import { nextSearchAt, reviewDay } from './refresh-window';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { timingSafeEqual } from 'node:crypto';
import { adminDb } from '@/lib/firebase-admin';
import { generateReply } from '@/ai/reply';
import { reserveAiReplies, releaseAiReplies } from '@/lib/ai-quota';
import { ApifyRejectedError, startApifyRun, fetchDatasetReviews } from './apify';
import { AUTO_FETCH_PLANS, REVIEW_RETENTION_MS } from './types';

const MAX_NEW_PER_RUN = 20;

/** `plan` = ownerPlan da empresa ('free' | 'premium' | 'pro'). */
export function isEligiblePlan(status: unknown): boolean {
  return typeof status === 'string' && (AUTO_FETCH_PLANS as readonly string[]).includes(status);
}

/** Comparação de segredos sem vazar tempo de resposta. */
export function safeEqual(a: string | null | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function appUrl(): string {
  return (process.env.APP_URL || 'https://useproovaai.com.br').replace(/\/$/, '');
}

/** Inicia a busca na Apify para uma empresa. O resultado volta pelo webhook. */
export async function startSyncForBusiness(businessId: string, mode: 'manual' | 'automatic') {
  const secret = process.env.APIFY_WEBHOOK_SECRET;
  const db = adminDb();
  const ref = db.doc(`businesses/${businessId}`);
  // Documento privado, separado do perfil público. Buscas manuais não alteram a cota.
  const quota = db.doc(`rate_limits/auto_reviews_${businessId}`);
  // O cron e o botão disputam a mesma reserva. A transação pode ser repetida pelo Firestore.
  const task = db.collection(REVIEW_QUEUE).doc(businessId);
  const slot = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const previous = snap.get('lastReviewSyncAt') as Timestamp | undefined;
    const lastAt = previous?.toMillis() ?? 0;
    const skip = { started: false as const, lastAt };
    if (mode === 'automatic') {
      const job = await tx.get(task);
      if (!job.exists || job.get('dueAt').toMillis() > now) return skip;
      if (!eligible(snap.data())) {
        tx.delete(task);
        return skip;
      }
      const day = reviewDay(now);
      const used = (await tx.get(quota)).get('day') === day;
      if (used || now < nextSearchAt(lastAt, mode)) {
        const due = used ? scheduledAt(businessId, now, true, lastAt) : nextSearchAt(lastAt, mode);
        tx.update(task, {dueAt:Timestamp.fromMillis(due)});
        return skip;
      }
      // A próxima data, a cota e o intervalo são reservados na mesma transação.
      tx.update(task, {
        dueAt:Timestamp.fromMillis(scheduledAt(businessId, now, true, now)),
        attemptedAt:Timestamp.fromMillis(now), runId:FieldValue.delete(), status:'reserved',
      });
      tx.set(quota, { day, expireAt: new Date(now + 48 * 3600000) });
    }
    if (mode === 'manual' && (!eligible(snap.data()) || now < nextSearchAt(lastAt, mode))) return skip;
    tx.update(ref, { lastReviewSyncAt: Timestamp.fromMillis(now) });
    return { started: true as const, lastAt: now, previous, placeId: snap.get('googlePlaceId'), firstTime: !snap.get('reviewsBackfilled') };
  });
  if (!slot.started) return slot;

  let runId: string;
  try {
    if (!secret) throw new ApifyRejectedError('APIFY_WEBHOOK_SECRET não configurado.');
    const webhookUrl = `${appUrl()}/api/webhooks/apify?biz=${encodeURIComponent(businessId)}&secret=${encodeURIComponent(secret)}`;
    const run = await startApifyRun({
      placeId:slot.placeId,
      webhookUrl,
      maxReviews: MAX_NEW_PER_RUN,
      startDate: slot.firstTime ? '30 days' : '3 days',
    });
    runId = run.runId;
  } catch (error) {
    // Em timeout ou erro 5xx, o Apify pode ter aceitado a execução. Evita repetir a cobrança.
    if (mode === 'manual' && !(error instanceof ApifyRejectedError)) throw error;
    await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).get('lastReviewSyncAt');
      if (current?.toMillis() === slot.lastAt) {
        if (mode === 'automatic') {
          const job = await tx.get(task);
          if (!(error instanceof ApifyRejectedError)) {
            if (job.exists) tx.update(task, {status:'unconfirmed'});
            return;
          }
          tx.delete(quota);
          if (job.exists) tx.update(task, {status:'rejected', dueAt:Timestamp.fromMillis(Date.now()+3600000)});
        }
        tx.update(ref, { lastReviewSyncAt: slot.previous ?? FieldValue.delete() });
      }
    });
    throw error;
  }
  try {
    await ref.update({ lastReviewRunId: runId });
    if (mode === 'automatic') await task.update({status:'started', runId});
  } catch (error) {
    console.error('[reviews] Falha ao registrar busca iniciada', businessId, runId, error);
  }
  return { started: true as const, lastAt: slot.lastAt };
}

/** Salva avaliações novas (sem resposta do dono) com rascunho da IA. Devolve quantas entraram. */
export async function ingestDataset(businessId: string, datasetId: string): Promise<{ saved: number; skipped: number }> {
  const db = adminDb();
  const bizSnap = await db.doc(`businesses/${businessId}`).get();
  if (!bizSnap.exists) throw new Error('Empresa não encontrada.');
  const biz = bizSnap.data()!;
  if (!isEligiblePlan(biz.ownerPlan) || biz.ownerLocked === true || biz.isDemo === true) return { saved: 0, skipped: 0 };
  // A cota de IA e o plano ficam na conta da pessoa dona.
  const uid: string = biz.ownerUid;
  const ownerSnap = await db.doc(`users/${uid}`).get();
  const membershipStatus = ownerSnap.data()?.membershipStatus;
  const user = biz;

  const all = await fetchDatasetReviews(datasetId);
  const open = all.filter((r) => !r.ownerReply);
  const col = db.collection(`businesses/${businessId}/googleReviews`);
  const existing = open.length ? await db.getAll(...open.map((r) => col.doc(r.reviewId.replace(/\//g, '_')))) : [];
  const fresh = open.filter((_, i) => !existing[i].exists).slice(0, MAX_NEW_PER_RUN);

  let saved = 0;
  for (let i = 0; i < fresh.length; i += 3) {
    await Promise.all(fresh.slice(i, i + 3).map(async (r) => {
      let aiReply: string | null = null;
      let reserved = false;
      try {
        // Cota mensal de IA: estourou, a avaliação entra sem rascunho (a IA pode ser pedida depois no painel).
        reserved = (await reserveAiReplies(uid, membershipStatus, 1)).ok;
        if (reserved) aiReply = await generateReply({
          authorName: r.authorName, rating: r.rating, text: r.text,
          companyName: user.companyName || '', businessType: user.businessType, contactWhatsapp: user.contactWhatsapp || undefined,
        });
      } catch (e) {
        console.error('[reviews] IA falhou, salvando sem rascunho:', (e as Error).message);
        if (reserved) await releaseAiReplies(uid, 1);
      }
      await col.doc(r.reviewId.replace(/\//g, '_')).create({
        ...r, status: 'pending', aiReply, source: 'apify', fetchedAt: FieldValue.serverTimestamp(),
        expireAt: Timestamp.fromMillis(Date.now() + REVIEW_RETENTION_MS),
      }).then(() => { saved++; }).catch((e) => { if (e?.code !== 6) throw e; }); // 6 = já existe
    }));
  }
  // A busca dos últimos 30 dias só conta como feita depois que o resultado chegou com sucesso.
  await db.doc(`businesses/${businessId}`).update({ reviewsBackfilled: true }).catch(() => {});
  return { saved, skipped: all.length - saved };
}

/**
 * Apaga as avaliações do Google guardadas há mais de 30 dias (de uma empresa).
 * Devolve quantas foram removidas. Chamada pelo cron diário.
 */
export async function purgeExpiredReviews(businessId: string): Promise<number> {
  const db = adminDb();
  const cutoff = Timestamp.fromMillis(Date.now() - REVIEW_RETENTION_MS);
  const snap = await db.collection(`businesses/${businessId}/googleReviews`).where('fetchedAt', '<', cutoff).limit(300).get();
  if (snap.empty) return 0;
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return snap.size;
}
