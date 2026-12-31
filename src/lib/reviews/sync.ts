import { eligible, REVIEW_QUEUE, scheduledAt } from './queue';
import { nextSearchAt, reviewDay } from './refresh-window';
import { FieldValue, Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { timingSafeEqual } from 'node:crypto';
import { adminDb } from '@/lib/firebase-admin';
import { generateReply } from '@/ai/reply';
import { reserveInTransaction, monthKey } from '@/lib/ai-quota';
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
  const x = Buffer.from(a),
    y = Buffer.from(b);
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
  const binding = db.collection('review_imports').doc(businessId);
  const task = db.collection(REVIEW_QUEUE).doc(businessId);
  const slot = await db.runTransaction(async (tx) => {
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
        tx.update(task, { dueAt: Timestamp.fromMillis(due) });
        return skip;
      }
      // A próxima data, a cota e o intervalo são reservados na mesma transação.
      tx.update(task, {
        dueAt: Timestamp.fromMillis(scheduledAt(businessId, now, true, now)),
        attemptedAt: Timestamp.fromMillis(now),
        runId: FieldValue.delete(),
        status: 'reserved',
      });
      tx.set(quota, { day, expireAt: new Date(now + 48 * 3600000) });
    }
    if (mode === 'manual' && (!eligible(snap.data()) || now < nextSearchAt(lastAt, mode))) return skip;
    tx.set(binding, { at: now, placeId: snap.get('googlePlaceId'), ownerUid: snap.get('ownerUid') ?? null });
    tx.update(ref, { lastReviewSyncAt: Timestamp.fromMillis(now) });
    return {
      started: true as const,
      lastAt: now,
      previous,
      placeId: snap.get('googlePlaceId'),
      firstTime: !snap.get('reviewsBackfilled'),
    };
  });
  if (!slot.started) return slot;

  let runId: string, datasetId: string;
  try {
    if (!secret) throw new ApifyRejectedError('APIFY_WEBHOOK_SECRET não configurado.');
    const webhookUrl = `${appUrl()}/api/webhooks/apify?biz=${encodeURIComponent(businessId)}&secret=${encodeURIComponent(secret)}`;
    const run = await startApifyRun({
      placeId: slot.placeId,
      webhookUrl,
      maxReviews: MAX_NEW_PER_RUN,
      startDate: slot.firstTime ? '30 days' : '3 days',
    });
    runId = run.runId;
    datasetId = run.datasetId;
  } catch (error) {
    // Em timeout ou erro 5xx, o Apify pode ter aceitado a execução. Evita repetir a cobrança.
    if (mode === 'manual' && !(error instanceof ApifyRejectedError)) throw error;
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).get('lastReviewSyncAt');
      if (current?.toMillis() === slot.lastAt) {
        if (mode === 'automatic') {
          const job = await tx.get(task);
          if (!(error instanceof ApifyRejectedError)) {
            if (job.exists) tx.update(task, { status: 'unconfirmed' });
            return;
          }
          tx.delete(quota);
          if (job.exists)
            tx.update(task, { status: 'rejected', dueAt: Timestamp.fromMillis(Date.now() + 3600000) });
        }
        tx.delete(binding);
        tx.update(ref, { lastReviewSyncAt: slot.previous ?? FieldValue.delete() });
      }
    });
    throw error;
  }
  try {
    await db.runTransaction(async (tx) => {
      const [biz, link] = await tx.getAll(ref, binding);
      if (link.get('at') !== slot.lastAt || biz.get('googlePlaceId') !== slot.placeId) return;
      const queued = mode === 'automatic' && (await tx.get(task)).exists;
      tx.update(binding, { runId, datasetId });
      tx.update(ref, { lastReviewRunId: runId });
      if (queued) tx.update(task, { status: 'started', runId });
    });
  } catch (error) {
    console.error('[reviews] Falha ao registrar busca iniciada', businessId, runId, error);
    throw error;
  }
  return { started: true as const, lastAt: slot.lastAt };
}

/** O vínculo privado é criado pelo servidor quando inicia a busca, nunca pelo webhook. */
export async function ingestDataset(businessId: string, runId: string, datasetId: string) {
  const db = adminDb();
  const ref = db.collection('businesses').doc(businessId);
  const binding = db.collection('review_imports').doc(businessId);
  const [business, run] = await db.getAll(ref, binding);
  const ignored = { saved: 0, skipped: 0, ignored: true };
  const matches = (biz?: DocumentData, link?: DocumentData) =>
    eligible(biz) &&
    link?.runId === runId &&
    link.datasetId === datasetId &&
    link.placeId === biz?.googlePlaceId &&
    link.ownerUid === biz?.ownerUid;
  // Uma execução muito rápida pode terminar antes de o POST do Apify retornar.
  if (run.exists && !run.get('runId') && Date.now() - run.get('at') < 30000)
    throw new Error('Registro da execução em andamento');
  if (!matches(business.data(), run.data()) || run.get('completed')) return ignored;
  const placeId = run.get('placeId');
  const uid = run.get('ownerUid');
  const aiDeadline = Date.now() + 25000;
  const all = await fetchDatasetReviews(datasetId);
  // O ator pode omitir placeId no formato plano. O dataset verificado pertence a um único local.
  const valid = all.filter((r) => !r.placeId || r.placeId === placeId);
  if (all.length && !valid.length) return { ...ignored, skipped: all.length };
  const candidates = valid.filter((r) => !r.ownerReply).slice(0, MAX_NEW_PER_RUN);
  let saved = 0;
  for (let i = 0; i < candidates.length; i += 3) {
    await Promise.all(
      candidates.slice(i, i + 3).map(async (r) => {
        const review = ref.collection('googleReviews').doc(r.reviewId.replace(/\//g, '_'));
        const month = monthKey();
        const hold = db.collection('review_ai_holds').doc();
        const usage = db.doc(`users/${uid}/usage/${month}`);
        // O mesmo commit cria a avaliação e reserva crédito. Apenas o vencedor chama a IA.
        const claim = await db.runTransaction(async (tx) => {
          const [biz, link, item] = await tx.getAll(ref, binding, review);
          if (item.exists || !matches(biz.data(), link.data())) return null;
          const user = await tx.get(db.collection('users').doc(uid));
          const reserved =
            Date.now() < aiDeadline &&
            user.exists &&
            (await reserveInTransaction(tx, uid, user.get('membershipStatus'), 1, month)).ok;
          if (reserved)
            tx.create(hold, { review, usage, runId, expiresAt: Timestamp.fromMillis(Date.now() + 120000) });
          tx.create(review, {
            ...r,
            placeId,
            status: 'pending',
            aiReply: null,
            aiPending: reserved,
            source: 'apify',
            runId,
            fetchedAt: FieldValue.serverTimestamp(),
            expireAt: Timestamp.fromMillis(Date.now() + REVIEW_RETENTION_MS),
          });
          return { reserved, profile: biz.data()! };
        });
        if (!claim) return;
        saved++;
        if (!claim.reserved) return;
        let reply: string | null = null;
        try {
          reply = await generateReply({
            authorName: r.authorName,
            rating: r.rating,
            text: r.text,
            companyName: claim.profile.companyName || '',
            businessType: claim.profile.businessType,
            contactWhatsapp: claim.profile.contactWhatsapp || undefined,
          });
        } catch {
          console.error('[reviews] Falha ao gerar rascunho', businessId, runId);
        }
        await db.runTransaction(async (tx) => {
          const [biz, link, item, credit] = await tx.getAll(ref, binding, review, hold);
          if (!credit.exists) return;
          tx.delete(hold);
          const pending = item.get('aiPending') && item.get('runId') === runId;
          const current = matches(biz.data(), link.data());
          if (!pending || !reply || !current) tx.update(usage, { aiReplies: FieldValue.increment(-1) });
          if (!pending) return;
          if (!current && biz.get('googlePlaceId') !== placeId) tx.delete(review);
          else tx.update(review, { aiPending: false, aiReply: current ? reply : null });
        });
      }),
    );
  }
  await db.runTransaction(async (tx) => {
    const [biz, link] = await tx.getAll(ref, binding);
    if (!matches(biz.data(), link.data()) || link.get('completed')) return;
    tx.update(ref, { reviewsBackfilled: true });
    tx.update(binding, { completed: true });
  });
  return { saved, skipped: all.length - saved };
}

/**
 * Apaga as avaliações do Google guardadas há mais de 30 dias (de uma empresa).
 * Devolve quantas foram removidas. Chamada pelo cron diário.
 */
export async function purgeExpiredReviews(businessId: string): Promise<number> {
  const db = adminDb();
  const cutoff = Timestamp.fromMillis(Date.now() - REVIEW_RETENTION_MS);
  const snap = await db
    .collection(`businesses/${businessId}/googleReviews`)
    .where('fetchedAt', '<', cutoff)
    .limit(300)
    .get();
  if (snap.empty) return 0;
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  return snap.size;
}
