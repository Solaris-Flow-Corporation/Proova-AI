'use server';

import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';
import { normalizeBrWhatsapp } from '@/lib/whatsapp';

/** Versão do texto de consentimento do WhatsApp de suporte (Termos 4.1, cláusula 8). */
const CONSENT_VERSION = '4.1';

/**
 * Guarda o WhatsApp de suporte do usuário na coleção global `support_contacts/{uid}`.
 *
 * A coleção é só do servidor e da equipe: as regras do Firestore negam leitura e escrita ao cliente
 * (só admin lê, pela Regra Mestra). Por isso a gravação passa por aqui, com o ID token verificado e o
 * número validado no servidor, e o contato NÃO fica no perfil do usuário.
 */
export async function saveSupportContactAction(
  idToken: string,
  input: { whatsapp: string; source?: 'signup' | 'settings' },
): Promise<{ ok: true } | { ok: false; error: string }> {
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; }
  catch { return { ok: false, error: 'Sessão expirada. Entre novamente.' }; }

  const whatsapp = normalizeBrWhatsapp(input.whatsapp);
  if (!whatsapp) return { ok: false, error: 'WhatsApp inválido.' };

  try {
    const db = adminDb();
    const user = (await db.doc(`users/${uid}`).get()).data() || {};
    const ref = db.doc(`support_contacts/${uid}`);
    const snap = await ref.get();
    const base = {
      userId: uid,
      whatsapp,
      name: String(user.name || '').slice(0, 120),
      email: String(user.email || '').toLowerCase().slice(0, 200),
      consentVersion: CONSENT_VERSION,
      consentAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (snap.exists) {
      await ref.update(base); // mantém status e histórico do atendimento
    } else {
      await ref.set({
        ...base,
        source: input.source === 'settings' ? 'settings' : 'signup',
        welcomeStatus: 'pending', // pending → contacted (o time marca depois das boas-vindas)
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (e) {
    console.error('[saveSupportContactAction]', e);
    return { ok: false, error: 'Não foi possível salvar o WhatsApp agora.' };
  }
}
