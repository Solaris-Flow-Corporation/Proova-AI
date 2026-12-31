'use server';

import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { generateReply } from '@/ai/reply';
import { reserveAiReplies, releaseAiReplies, QUOTA_MESSAGE, monthKey, DEMO_AI_LIMIT } from '@/lib/ai-quota';
import { isTransientError } from '@/ai/resilience';
import { AI_MONTHLY_LIMIT, ppPlanOf, PLAN_LABEL } from '@/lib/pp-plans';
import { ownedBusiness, ownedBusinesses } from '@/lib/owner-business';


/**
 * Em produção o Next.js esconde a mensagem de qualquer erro LANÇADO por uma server action ("An error occurred in the Server
 * Components render..."). Por isso as ações devolvem o erro como resultado, com texto que o usuário consegue ler.
 */
export type ReplyResult = { ok: true; reply: string; remaining: number; limit: number } | { ok: false; error: string };

function friendlyAiError(e: unknown): string {
  const msg = String((e as any)?.message || e || '');
  if (isTransientError(e)) return 'A IA está sobrecarregada agora. Tente de novo em instantes (a resposta não foi descontada da sua cota).';
  if (/api key|permission|PERMISSION_DENIED|UNAUTHENTICATED|not found|NOT_FOUND|INVALID_ARGUMENT/i.test(msg)) return `A IA não está configurada corretamente no servidor (${msg.slice(0, 140)}). Avise o suporte.`;
  return `Não consegui gerar a resposta agora: ${msg.slice(0, 160) || 'erro desconhecido'}.`;
}

/**
 * Regerar resposta por IA no painel. Exige login (ID token), usa os dados da empresa do próprio
 * banco (não confia no que o navegador manda) e consome a cota mensal do plano.
 */
export async function regenerateReplyAction(
  idToken: string,
  input: { googleReviewId?: string; authorName: string; testimonialText: string; rating: number; clientSharedContact?: boolean; mode?: 'public' | 'message'; businessId?: string },
): Promise<ReplyResult> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { return { ok: false, error: 'Sessão expirada. Entre novamente.' }; }

  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) return { ok: false, error: 'Conta não encontrada.' };
  const user = snap.data()!;
  const biz = await ownedBusiness(uid, user, input.businessId);
  if (!biz) return { ok: false, error: 'Cadastre sua empresa em Configurações para usar a IA.' };

  const db = adminDb();
  const company = db.doc(`businesses/${biz.id}`);
  let review: FirebaseFirestore.DocumentSnapshot | undefined;
  if (input.googleReviewId !== undefined) {
    const id = input.googleReviewId;
    if (typeof id !== 'string' || !id || id.includes('/') || !biz.data.googlePlaceId)
      return { ok: false, error: 'Avaliação inválida.' };
    review = await company.collection('googleReviews').doc(id).get();
    const data = review.data();
    if (!data || data.placeId !== biz.data.googlePlaceId || (data.aiPending && Date.now() - data.fetchedAt?.toMillis() < 60000))
      return { ok: false, error: 'Avaliação indisponível.' };
    input = { authorName: data.authorName, testimonialText: data.text, rating: data.rating, mode: 'public' };
  }

  const quota = await reserveAiReplies(uid, user.membershipStatus, 1);
  if (!quota.ok) return { ok: false, error: QUOTA_MESSAGE };

  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  try {
    const reply = await generateReply({
      authorName: String(input.authorName || 'Cliente').slice(0, 80),
      rating,
      text: String(input.testimonialText || '').slice(0, 2000),
      companyName: biz.data.companyName || '',
      businessType: biz.data.businessType,
      contactWhatsapp: biz.data.contactWhatsapp || undefined,
      clientSharedContact: input.clientSharedContact === true,
      mode: input.mode === 'message' ? 'message' : 'public',
    });
    if (review) {
      const original = review;
      await db.runTransaction(async tx => {
        const [active, current] = await tx.getAll(company, original.ref);
        if (active.get('ownerUid') !== uid || active.get('googlePlaceId') !== biz.data.googlePlaceId ||
            current.get('placeId') !== biz.data.googlePlaceId || !current.updateTime?.isEqual(original.updateTime!))
          throw new Error('A avaliação mudou. Atualize o painel.');
        tx.update(original.ref, { aiReply: reply, aiPending: false });
      });
    }
    return { ok: true, reply, remaining: quota.remaining, limit: quota.limit };
  } catch (e) {
    console.error('[regenerateReplyAction]', e);
    await releaseAiReplies(uid, 1);
    return { ok: false, error: friendlyAiError(e) };
  }
}

/** Uso das respostas por IA no mês (para a tela de Configurações). Exige login; lê só a conta do próprio usuário. */
export async function getAiUsageAction(idToken: string): Promise<{ used: number; limit: number; remaining: number; resetAt: number; plan: string }> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { throw new Error('Sessão expirada. Entre novamente.'); }
  const db = adminDb();
  const [userSnap, usageSnap] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${uid}/usage/${monthKey()}`).get()]);
  const plan = ppPlanOf(userSnap.data()?.membershipStatus);
  const limit = userSnap.data()?.membershipStatus === 'pilot' ? DEMO_AI_LIMIT : AI_MONTHLY_LIMIT[plan];
  const used = Math.max(0, Number(usageSnap.data()?.aiReplies) || 0);
  // Vira no dia 1º às 00:00 de Fortaleza (UTC-3), o mesmo fuso do mês de referência da cota.
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const resetAt = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 3, 0, 0);
  return { used, limit, remaining: Math.max(0, limit - used), resetAt, plan: PLAN_LABEL[plan] };
}

/**
 * Resposta por IA sob demanda para uma crítica do Inbox privado (botão no cartão da crítica).
 * Só o dono da conta; usa os dados da crítica gravados no banco; consome 1 resposta da cota mensal.
 * Grava o rascunho em aiReplyDraft e devolve o texto.
 */
export async function generateInboxReplyAction(idToken: string, feedbackId: string, businessId?: string): Promise<ReplyResult> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { return { ok: false, error: 'Sessão expirada. Entre novamente.' }; }
  if (typeof feedbackId !== 'string' || !feedbackId || feedbackId.includes('/')) return { ok: false, error: 'Crítica inválida.' };

  const db = adminDb();
  const userSnap = await db.doc(`users/${uid}`).get();
  if (!userSnap.exists) return { ok: false, error: 'Conta não encontrada.' };
  const user = userSnap.data()!;
  // Sem businessId, procura a crítica entre as empresas da conta (a ativa primeiro).
  let biz: { id: string; data: Record<string, any> } | null = null;
  let ref = null as FirebaseFirestore.DocumentReference | null;
  let fb = null as FirebaseFirestore.DocumentSnapshot | null;
  for (const b of await ownedBusinesses(uid, user, businessId)) {
    const r = db.doc(`businesses/${b.id}/private_feedbacks/${feedbackId}`);
    const snap = await r.get();
    if (snap.exists) { biz = b; ref = r; fb = snap; break; }
  }
  if (!biz || !ref || !fb) return { ok: false, error: 'Crítica não encontrada.' };
  const f = fb.data()!;

  const quota = await reserveAiReplies(uid, user.membershipStatus, 1);
  if (!quota.ok) return { ok: false, error: QUOTA_MESSAGE };
  try {
    const reply = await generateReply({
      authorName: String(f.userName || 'Cliente').slice(0, 80),
      rating: Math.min(5, Math.max(1, Math.round(Number(f.rating) || 1))),
      text: String(f.text || '').trim().slice(0, 2000) || '[Avaliação apenas com nota]',
      companyName: biz.data.companyName || '',
      businessType: biz.data.businessType,
      contactWhatsapp: biz.data.contactWhatsapp || undefined,
      clientSharedContact: !!f.contactInfo,
      mode: 'message',
    });
    await ref.update({ aiReplyDraft: reply });
    return { ok: true, reply, remaining: quota.remaining, limit: quota.limit };
  } catch (e) {
    console.error('[generateInboxReplyAction]', e);
    await releaseAiReplies(uid, 1);
    return { ok: false, error: friendlyAiError(e) };
  }
}
