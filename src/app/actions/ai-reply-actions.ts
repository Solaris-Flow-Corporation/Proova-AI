'use server';

import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { generateReply } from '@/ai/reply';
import { reserveAiReplies, releaseAiReplies, QUOTA_MESSAGE, monthKey } from '@/lib/ai-quota';
import { AI_MONTHLY_LIMIT, ppPlanOf, PLAN_LABEL } from '@/lib/pp-plans';

/**
 * Regerar resposta por IA no painel. Exige login (ID token), usa os dados da empresa do próprio
 * banco (não confia no que o navegador manda) e consome a cota mensal do plano.
 */
export async function regenerateReplyAction(
  idToken: string,
  input: { authorName: string; testimonialText: string; rating: number; clientSharedContact?: boolean },
): Promise<{ reply: string; remaining: number; limit: number }> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { throw new Error('Sessão expirada. Entre novamente.'); }

  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) throw new Error('Conta não encontrada.');
  const user = snap.data()!;

  const quota = await reserveAiReplies(uid, user.membershipStatus, 1);
  if (!quota.ok) throw new Error(QUOTA_MESSAGE);

  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  try {
    const reply = await generateReply({
      authorName: String(input.authorName || 'Cliente').slice(0, 80),
      rating,
      text: String(input.testimonialText || '').slice(0, 2000),
      companyName: user.companyName || '',
      businessType: user.businessType,
      contactWhatsapp: user.contactWhatsapp || undefined,
      clientSharedContact: input.clientSharedContact === true,
    });
    return { reply, remaining: quota.remaining, limit: quota.limit };
  } catch (e) {
    await releaseAiReplies(uid, 1);
    throw e;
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
  const limit = AI_MONTHLY_LIMIT[plan];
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
export async function generateInboxReplyAction(idToken: string, feedbackId: string): Promise<{ reply: string; remaining: number; limit: number }> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { throw new Error('Sessão expirada. Entre novamente.'); }
  if (typeof feedbackId !== 'string' || !feedbackId || feedbackId.includes('/')) throw new Error('Crítica inválida.');

  const db = adminDb();
  const userSnap = await db.doc(`users/${uid}`).get();
  if (!userSnap.exists) throw new Error('Conta não encontrada.');
  const user = userSnap.data()!;
  const ref = db.doc(`users/${uid}/private_feedbacks/${feedbackId}`);
  const fb = await ref.get();
  if (!fb.exists) throw new Error('Crítica não encontrada.');
  const f = fb.data()!;

  const quota = await reserveAiReplies(uid, user.membershipStatus, 1);
  if (!quota.ok) throw new Error(QUOTA_MESSAGE);
  try {
    const reply = await generateReply({
      authorName: String(f.userName || 'Cliente').slice(0, 80),
      rating: Math.min(5, Math.max(1, Math.round(Number(f.rating) || 1))),
      text: String(f.text || '').trim().slice(0, 2000) || '[Avaliação apenas com nota]',
      companyName: user.companyName || '',
      businessType: user.businessType,
      contactWhatsapp: user.contactWhatsapp || undefined,
      clientSharedContact: !!f.contactInfo,
    });
    await ref.update({ aiReplyDraft: reply });
    return { reply, remaining: quota.remaining, limit: quota.limit };
  } catch (e) {
    await releaseAiReplies(uid, 1);
    throw e;
  }
}
