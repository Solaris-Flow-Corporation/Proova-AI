'use server';

import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { isAccessLocked } from '@/lib/trial';
import { checkRateLimit } from '@/lib/rate-limit';
import { sendFeedbackAlert } from '@/lib/feedback-alert';
import { generateReply } from '@/ai/reply';
import { classifyCritic } from '@/ai/classify';
import { keywordCategories } from '@/lib/critic-categories';
import { after } from 'next/server';
import { reserveAiReplies, releaseAiReplies } from '@/lib/ai-quota';
import { notifyOwnerNewFeedback } from '@/lib/inbox-alert';

/** Versão do texto de autorização exibido no formulário de coleta (mude ao alterar o texto). */
const CONSENT_TEXT_VERSION = '2026-11-v2';

/**
 * Salva um depoimento com resposta automática via IA.
 */
export async function submitTestimonialAction(data: {
  targetUserId: string;
  destination: 'public' | 'private';
  userName: string;
  userEmail?: string;
  rating: number;
  text: string;
  videoUrl?: string;
  photoUrl?: string;
  /** Autorização do cliente final para publicar o depoimento (obrigatória no envio público). */
  publishConsent?: boolean;
  mediaConsent?: boolean;
}) {
  try {
    await checkRateLimit('submit_testimonial', 15, 'Limite de envios excedido. Tente novamente em instantes.');
    const db = adminDb();

    // Validação no servidor: o formulário é público e este é o único caminho de escrita (as regras do Firestore bloqueiam o resto).
    const idOk = (v: unknown) => typeof v === 'string' && !!v && v.length <= 128 && !v.includes('/');
    const urlOk = (v: unknown) => v == null || v === '' || (typeof v === 'string' && v.length <= 600 && /^https:\/\//i.test(v));
    if (!idOk(data.targetUserId)) throw new Error('Empresa não localizada.');
    if (data.destination !== 'public' && data.destination !== 'private') throw new Error('Envio inválido.');
    if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) throw new Error('Nota inválida.');
    if (typeof data.text !== 'string' || data.text.length > 3000) throw new Error('Texto muito longo.');
    if (typeof data.userName !== 'string' || data.userName.length > 100) throw new Error('Nome inválido.');
    // E-mail é opcional (o formulário não pede mais): vazio é aceito; se vier preenchido, precisa ser válido.
    if (data.userEmail != null && (typeof data.userEmail !== 'string' || data.userEmail.length > 200 || (data.userEmail.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.userEmail.trim())))) throw new Error('E-mail inválido.');
    data.userEmail = (data.userEmail || '').trim();
    if (!urlOk(data.videoUrl) || !urlOk(data.photoUrl)) throw new Error('Mídia inválida.');
    
    if (data.destination === 'public' && data.publishConsent !== true) {
      throw new Error('É necessário autorizar a publicação do depoimento para enviar.');
    }

    const userRef = db.doc(`users/${data.targetUserId}`);
    const userSnap = await userRef.get();
    if (!userSnap.exists) throw new Error("Empresa não localizada.");
    
    const userData = userSnap.data()!;
    if (isAccessLocked(userData)) throw new Error('Esta página está temporariamente fora do ar.');
    const status = userData.membershipStatus || 'base';
    // Motivos da crítica: começa já, em paralelo com a resposta da IA (com limite de tempo e palavras-chave como reserva).
    const shieldEarly = data.destination === 'private' || data.rating <= 3;
    const categoriesPromise: Promise<string[] | null> = shieldEarly && data.text?.trim()
      ? Promise.race([classifyCritic(data.text, data.rating), new Promise<string[]>((r) => setTimeout(() => r(keywordCategories(data.text)), 7000))])
      : Promise.resolve(null);
    const isPremium = status === 'gold' || status === 'enterprise' || status === 'trial';

    // Piloto Automático: gera resposta por IA. Se a IA falhar, o depoimento é salvo sem resposta.
    let aiReply = null;
    if (isPremium) {
      let reserved = false;
      try {
        // Cota mensal: se estourar, o depoimento é salvo normalmente, só sem resposta automática.
        reserved = (await reserveAiReplies(data.targetUserId, status, 1)).ok;
        if (reserved) {
          aiReply = await generateReply({
            authorName: data.userName,
            text: data.text?.trim() || (data.videoUrl ? '[Depoimento em Vídeo]' : '[Avaliação apenas com nota]'),
            rating: data.rating,
            companyName: userData.companyName,
            businessType: userData.businessType,
            contactWhatsapp: userData.contactWhatsapp || undefined,
          });
        }
      } catch (error) {
        console.error('Falha ao gerar resposta automática por IA:', error);
        if (reserved) await releaseAiReplies(data.targetUserId, 1);
      }
    }

    // Reputation Shield: notas de 1 a 3 estrelas NÃO vão para a página pública; caem no Inbox Privado do dono.
    const isShield = data.destination === 'private' || data.rating <= 3;
    // Avaliação só com nota (sem texto/mídia) não vai direto para a página pública: fica na moderação.
    const hasContent = !!(data.text?.trim() || data.videoUrl || data.photoUrl);
    const initialStatus = isShield ? 'new' : (hasContent ? 'approved' : 'pending');

    // Nota baixa: a resposta da IA vira rascunho (não aparece na página pública até o dono aprovar).
    const isLowRating = data.rating <= 3;
    // Motivos da crítica (IA, com palavras-chave como reserva): alimentam os resumos do Inbox.
    const categories = await categoriesPromise;
    const testimonialData = {
      userName: data.userName?.trim() || 'Cliente',
      userEmail: (data.userEmail || '').trim().toLowerCase(),
      rating: data.rating,
      text: data.text.trim(),
      videoUrl: data.videoUrl || null,
      photoUrl: data.photoUrl || null,
      status: initialStatus,
      aiReply: isLowRating ? null : aiReply,
      aiReplyDraft: isLowRating ? aiReply : null,
      categories,
      createdAt: FieldValue.serverTimestamp(),
      // Registro da autorização dada pelo cliente final (data e versão do texto exibido no formulário).
      consent: data.destination === 'public'
        ? { publish: true, media: data.mediaConsent === true, textVersion: CONSENT_TEXT_VERSION, at: FieldValue.serverTimestamp() }
        : null,
    };

    const collectionName = isShield ? 'private_feedbacks' : 'testimonials';
    await userRef.update({ testimonialsCount: FieldValue.increment(1) });
    const created = await db.collection(`users/${data.targetUserId}/${collectionName}`).add(testimonialData);

    // Ativação: 1ª avaliação recebida pela empresa (alimenta o funil em /admin/growth)
    if (!(userData.testimonialsCount > 0)) {
      try {
        const { bumpEvent } = await import('@/lib/analytics-server');
        await bumpEvent('first_feedback', userData.attribution?.source || 'direto', true);
        const { adminDb } = await import('@/lib/firebase-admin');
        const { FieldValue } = await import('firebase-admin/firestore');
        await adminDb().doc(`users/${data.targetUserId}`).update({ firstFeedbackAt: FieldValue.serverTimestamp() });
      } catch { /* métrica nunca bloqueia o envio */ }
    }
    // Ativação: 1º depoimento que chegou a ficar público (aprovado direto, com texto ou mídia)
    if (initialStatus === 'approved' && !userData.firstApprovedAt) {
      try {
        const { bumpEvent } = await import('@/lib/analytics-server');
        const { adminDb } = await import('@/lib/firebase-admin');
        const { FieldValue } = await import('firebase-admin/firestore');
        await adminDb().doc(`users/${data.targetUserId}`).update({ firstApprovedAt: FieldValue.serverTimestamp() });
        await bumpEvent('first_approved', userData.attribution?.source || 'direto', true);
      } catch { /* métrica nunca bloqueia o envio */ }
    }

    // Aviso no Inbox (contador + push nos planos pagos) e e-mail (Premium).
    // Roda DEPOIS da resposta ao cliente (after): a avaliação é gravada e o cliente segue, e o aviso não depende do tempo da IA.
    after(async () => {
    if (isShield) await notifyOwnerNewFeedback(data.targetUserId, { clientName: testimonialData.userName, rating: data.rating, push: isPremium });
    if (isPremium) {
      if (isShield) {
        await sendFeedbackAlert({
          ownerEmail: userData.email,
          companyName: userData.companyName,
          clientName: testimonialData.userName,
          rating: data.rating,
          text: testimonialData.text,
          clientEmail: testimonialData.userEmail || undefined,
          kind: 'new',
        });
      }
    }
    });

    return { success: true, id: created.id, collection: collectionName };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
