'use server';

import { adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { checkRateLimit } from '@/lib/rate-limit';
import { normalizeBrWhatsapp } from '@/lib/whatsapp';
import { sendFeedbackAlert } from '@/lib/feedback-alert';
import { generateReply } from '@/ai/reply';
import { classifyCritic } from '@/ai/classify';
import { keywordCategories } from '@/lib/critic-categories';
import { after } from 'next/server';
import { reserveAiReplies, releaseAiReplies } from '@/lib/ai-quota';
import { notifyOwnerNewFeedback } from '@/lib/inbox-alert';

/** Versão do texto de autorização exibido no formulário de coleta (mude ao alterar o texto). */
const CONSENT_TEXT_VERSION = '2026-12-v3';

/**
 * Salva um depoimento com resposta automática via IA.
 */
export async function submitTestimonialAction(data: {
  businessId: string;
  destination: 'public' | 'private';
  userName: string;
  userEmail?: string;
  /** Contato opcional do cliente que deu 4 ou 5 estrelas (WhatsApp ou e-mail), para a empresa agradecer pessoalmente. */
  contact?: string;
  rating: number;
  text: string;
  videoUrl?: string;
  photoUrl?: string;
  /** Autorização do cliente final para publicar o depoimento (obrigatória no envio público). */
  publishConsent?: boolean;
  /** Notas de 1 a 3 (Inbox privado): autorização (opcional) para uso interno, em estudo e melhoria do estabelecimento. Não é autorização de publicação. */
  improvementConsent?: boolean;
  mediaConsent?: boolean;
}) {
  try {
    await checkRateLimit('submit_testimonial', 15, 'Limite de envios excedido. Tente novamente em instantes.');
    const db = adminDb();

    // Validação no servidor: o formulário é público e este é o único caminho de escrita (as regras do Firestore bloqueiam o resto).
    const idOk = (v: unknown) => typeof v === 'string' && !!v && v.length <= 128 && !v.includes('/');
    const urlOk = (v: unknown) => v == null || v === '' || (typeof v === 'string' && v.length <= 600 && /^https:\/\//i.test(v));
    if (!idOk(data.businessId)) throw new Error('Empresa não localizada.');
    if (data.destination !== 'public' && data.destination !== 'private') throw new Error('Envio inválido.');
    if (!Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) throw new Error('Nota inválida.');
    if (typeof data.text !== 'string' || data.text.length > 3000) throw new Error('Texto muito longo.');
    if (typeof data.userName !== 'string' || data.userName.length > 100) throw new Error('Nome inválido.');
    if (data.userName.trim().length < 2) throw new Error('Informe seu primeiro nome para enviar.');
    // E-mail é opcional (o formulário não pede mais): vazio é aceito; se vier preenchido, precisa ser válido.
    if (data.userEmail != null && (typeof data.userEmail !== 'string' || data.userEmail.length > 200 || (data.userEmail.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.userEmail.trim())))) throw new Error('E-mail inválido.');
    data.userEmail = (data.userEmail || '').trim();
    if (!urlOk(data.videoUrl) || !urlOk(data.photoUrl)) throw new Error('Mídia inválida.');
    // Contato (opcional, em qualquer nota): e-mail válido ou WhatsApp brasileiro. Nas críticas, serve para a empresa retornar e resolver; nos elogios, para agradecer.
    let contactInfo: string | null = null;
    const rawContact = typeof data.contact === 'string' ? data.contact.trim().slice(0, 120) : '';
    if (rawContact) {
      const wa = normalizeBrWhatsapp(rawContact);
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawContact)) contactInfo = rawContact.toLowerCase();
      else if (wa) contactInfo = `+${wa}`;
      else throw new Error('Informe um WhatsApp com DDD ou um e-mail válido, ou deixe o campo em branco.');
    }
    
    // Críticas (1 a 3 estrelas) não são publicadas: a autorização de uso interno (estudo e melhoria) é opcional e vira um selo no Inbox.
    // Já os depoimentos de 4 e 5 estrelas só são enviados com a autorização de publicação.
    const isCriticConsent = data.destination === 'private' || data.rating <= 3;
    if (data.destination === 'public' && !isCriticConsent && data.publishConsent !== true) {
      throw new Error('É necessário autorizar a publicação do depoimento para enviar.');
    }

    const bizRef = db.doc(`businesses/${data.businessId}`);
    const bizSnap = await bizRef.get();
    if (!bizSnap.exists) throw new Error("Empresa não localizada.");
    const bizData = bizSnap.data()!;
    if (bizData.ownerLocked === true) throw new Error('Esta página está temporariamente fora do ar.');
    // Dados da pessoa dona (e-mail do aviso, plano da cota de IA, origem do cadastro) ficam no perfil dela, não na empresa.
    const ownerUid: string = bizData.ownerUid;
    const ownerSnap = await db.doc(`users/${ownerUid}`).get();
    // userData = perfil da pessoa dona + campos da empresa (nome, tipo, WhatsApp, contadores).
    const userData = { ...(ownerSnap.data() || {}), ...bizData } as Record<string, any>;
    const status = (ownerSnap.data()?.membershipStatus as string) || 'base';
    const shieldEarly = data.destination === 'private' || data.rating <= 3;
    const isPremium = bizData.ownerPlan === 'premium' || bizData.ownerPlan === 'pro';
    // A resposta da IA e os motivos da crítica NÃO seguram mais o envio: são gerados depois que o cliente já recebeu o "obrigado"
    // (bloco after() mais abaixo) e gravados no mesmo documento em seguida.

    // Inbox privado: notas de 1 a 3 estrelas NÃO vão para a página pública; caem no Inbox Privado do dono.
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
      // O documento do depoimento é legível por qualquer pessoa (widgets públicos): o contato NÃO fica nele, só um aviso de que existe.
      hasContact: !!contactInfo,
      // Crítica (Inbox privado, que só o dono e a equipe leem): o contato já vai junto, como se tivesse sido deixado depois do envio.
      ...(shieldEarly && contactInfo ? { contactInfo, contactAt: new Date() } : {}),
      aiReply: null,
      aiReplyDraft: null,
      categories: null,
      createdAt: FieldValue.serverTimestamp(),
      // Registro da autorização dada pelo cliente final (data e versão do texto exibido no formulário).
      consent: data.destination === 'public'
        ? (isShield
            ? { improvement: data.improvementConsent === true, publish: false, media: data.mediaConsent === true, textVersion: CONSENT_TEXT_VERSION, at: FieldValue.serverTimestamp() }
            : { publish: true, media: data.mediaConsent === true, textVersion: CONSENT_TEXT_VERSION, at: FieldValue.serverTimestamp() })
        : null,
    };

    const collectionName = isShield ? 'private_feedbacks' : 'testimonials';
    const created = bizRef.collection(collectionName).doc();
    const batch = db.batch();
    batch.update(bizRef, {
      testimonialsCount: FieldValue.increment(1),
      ...(isShield ? { inboxNewCount: FieldValue.increment(1) } : {}),
    });
    batch.create(created, testimonialData);
    if (contactInfo && !isShield) {
      batch.create(bizRef.collection('testimonial_contacts').doc(created.id), {
        contact: contactInfo, createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();

    // Ativação: 1ª avaliação recebida pela empresa (alimenta o funil em /admin/growth)
    if (!(userData.testimonialsCount > 0)) {
      try {
        const { bumpEvent } = await import('@/lib/analytics-server');
        await bumpEvent('first_feedback', userData.attribution?.source || 'direto', true);
        const { adminDb } = await import('@/lib/firebase-admin');
        const { FieldValue } = await import('firebase-admin/firestore');
        await adminDb().doc(`businesses/${data.businessId}`).update({ firstFeedbackAt: FieldValue.serverTimestamp() });
      } catch { /* métrica nunca bloqueia o envio */ }
    }
    // Ativação: 1º depoimento que chegou a ficar público (aprovado direto, com texto ou mídia)
    if (initialStatus === 'approved' && !userData.firstApprovedAt) {
      try {
        const { bumpEvent } = await import('@/lib/analytics-server');
        const { adminDb } = await import('@/lib/firebase-admin');
        const { FieldValue } = await import('firebase-admin/firestore');
        await adminDb().doc(`businesses/${data.businessId}`).update({ firstApprovedAt: FieldValue.serverTimestamp() });
        await bumpEvent('first_approved', userData.attribution?.source || 'direto', true);
      } catch { /* métrica nunca bloqueia o envio */ }
    }

    // Aviso no Inbox (push nos planos pagos) e e-mail (Premium).
    // Roda DEPOIS da resposta ao cliente (after): a avaliação é gravada e o cliente segue, e o aviso não depende do tempo da IA.
    after(async () => {
      const docRef = created;
      // Aviso ao dono primeiro (é o que importa rápido); a IA roda em paralelo e atualiza o documento quando terminar.
      const notify = async () => {
        if (isShield) await notifyOwnerNewFeedback(ownerUid, data.businessId, { clientName: testimonialData.userName, rating: data.rating, push: bizData.ownerPlan === 'pro' });
        if (isPremium && isShield) {
          await sendFeedbackAlert({
            businessId: data.businessId,
            ownerEmail: userData.email,
            companyName: userData.companyName,
            clientName: testimonialData.userName,
            rating: data.rating,
            text: testimonialData.text,
            clientEmail: testimonialData.userEmail || undefined,
            clientContact: shieldEarly ? contactInfo || undefined : undefined,
            kind: 'new',
          });
        }
      };
      // Piloto Automático: resposta por IA. Se falhar ou a cota acabar, o depoimento fica sem resposta (como antes).
      const reply = async () => {
        // Críticas (1 a 3 estrelas) não geram sozinhas: o dono pede no Inbox. 4 e 5 estrelas só geram a mensagem de agradecimento
        // quando o cliente deixou contato (sem contato não há para quem enviar). Respostas públicas ficam para o Google Maps.
        // Resposta automática: só no plano completo (o Starter responde manualmente pelo painel).
        if (bizData.ownerPlan !== 'pro' || isLowRating || !contactInfo) return;
        let reserved = false;
        try {
          reserved = (await reserveAiReplies(ownerUid, status, 1)).ok;
          if (!reserved) return;
          const text = await generateReply({
            authorName: data.userName,
            text: data.text?.trim() || (data.videoUrl ? '[Depoimento em Vídeo]' : '[Avaliação apenas com nota]'),
            rating: data.rating,
            companyName: userData.companyName,
            businessType: userData.businessType,
            contactWhatsapp: userData.contactWhatsapp || undefined,
            mode: 'message',
            clientSharedContact: true,
          });
          await docRef.update({ aiReply: text });
        } catch (error) {
          console.error('Falha ao gerar resposta automática por IA:', error);
          if (reserved) await releaseAiReplies(ownerUid, 1);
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

/** Contatos (WhatsApp/e-mail) deixados por clientes de 4 e 5 estrelas, para o dono da conta. Exige login; só lê a própria conta. */
export async function getTestimonialContactsAction(idToken: string, businessId: string, ids: string[]): Promise<Record<string, string>> {
  const { adminAuth } = await import('@/lib/firebase-admin');
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { return {}; }
  const list = (Array.isArray(ids) ? ids : []).filter((v) => typeof v === 'string' && v && v.length <= 128 && !v.includes('/')).slice(0, 30);
  const db = adminDb();
  if (typeof businessId !== 'string' || !businessId || businessId.includes('/')) return {};
  const biz = await db.doc(`businesses/${businessId}`).get();
  if (!biz.exists || biz.data()?.ownerUid !== uid) return {};
  const snaps = await Promise.all(list.map((id) => db.doc(`businesses/${businessId}/testimonial_contacts/${id}`).get()));
  const out: Record<string, string> = {};
  snaps.forEach((sn, i) => { const c = sn.data()?.contact; if (typeof c === 'string') out[list[i]] = c; });
  return out;
}
