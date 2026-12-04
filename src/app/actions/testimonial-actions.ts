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
    const shieldEarly = data.destination === 'private' || data.rating <= 3;
    const isPremium = status === 'gold' || status === 'enterprise' || status === 'trial';
    // A resposta da IA e os motivos da crítica NÃO seguram mais o envio: são gerados depois que o cliente já recebeu o "obrigado"
    // (bloco after() mais abaixo) e gravados no mesmo documento em seguida.

    // Reputation Shield: notas de 1 a 3 estrelas NÃO vão para a página pública; caem no Inbox Privado do dono.
    const isShield = data.destination === 'private' || data.rating <= 3;
    // Avaliação só com nota (sem texto/mídia) não vai direto para a página pública: fica na moderação.
    const hasContent = !!(data.text?.trim() || data.videoUrl || data.photoUrl);
    const initialStatus = isShield ? 'new' : (hasContent ? 'approved' : 'pending');

    // Nota baixa: a resposta da IA vira rascunho (não aparece na página pública até o dono aprovar).
    const isLowRating = data.rating <= 3;
    // Motivos da crítica (IA, com palavras-chave como reserva): alimentam os resumos do Inbox.
    const testimonialData = {
      userName: data.userName?.trim() || 'Cliente',
      userEmail: (data.userEmail || '').trim().toLowerCase(),
      rating: data.rating,
      text: data.text.trim(),
      videoUrl: data.videoUrl || null,
      photoUrl: data.photoUrl || null,
      status: initialStatus,
      aiReply: null,
      aiReplyDraft: null,
      categories: null,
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
      const docRef = created;
      // Aviso ao dono primeiro (é o que importa rápido); a IA roda em paralelo e atualiza o documento quando terminar.
      const notify = async () => {
        if (isShield) await notifyOwnerNewFeedback(data.targetUserId, { clientName: testimonialData.userName, rating: data.rating, push: isPremium });
        if (isPremium && isShield) {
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
      };
      // Piloto Automático: resposta por IA. Se falhar ou a cota acabar, o depoimento fica sem resposta (como antes).
      const reply = async () => {
        if (!isPremium) return;
        let reserved = false;
        try {
          reserved = (await reserveAiReplies(data.targetUserId, status, 1)).ok;
          if (!reserved) return;
          // Se o cliente já deixou contato enquanto a IA esperava, a resposta não manda ele chamar o WhatsApp da clínica.
          const shared = !!(await docRef.get()).data()?.contactInfo;
          const text = await generateReply({
            clientSharedContact: shared,
            authorName: data.userName,
            text: data.text?.trim() || (data.videoUrl ? '[Depoimento em Vídeo]' : '[Avaliação apenas com nota]'),
            rating: data.rating,
            companyName: userData.companyName,
            businessType: userData.businessType,
            contactWhatsapp: userData.contactWhatsapp || undefined,
          });
          await docRef.update(isLowRating ? { aiReplyDraft: text } : { aiReply: text });
        } catch (error) {
          console.error('Falha ao gerar resposta automática por IA:', error);
          if (reserved) await releaseAiReplies(data.targetUserId, 1);
        }
      };
      // Motivos da crítica (IA, com palavras-chave como reserva): alimentam os resumos do Inbox.
      const categorize = async () => {
        if (!(shieldEarly && data.text?.trim())) return;
        try {
          const cats = await Promise.race([classifyCritic(data.text, data.rating), new Promise<string[]>((r) => setTimeout(() => r(keywordCategories(data.text)), 7000))]);
          await docRef.update({ categories: cats });
        } catch (e) { console.error('Falha ao classificar crítica:', (e as Error).message); }
      };
      await Promise.allSettled([notify(), reply(), categorize()]);
    });

    return { success: true, id: created.id, collection: collectionName };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
