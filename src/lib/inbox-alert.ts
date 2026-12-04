import { FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '@/lib/firebase-admin';
import { SITE_URL } from '@/lib/site';

/**
 * Novo feedback crítico no Inbox do dono: soma no contador `inboxNewCount` (lido junto com o perfil,
 * sem leituras extras para o selo do menu) e, nos planos pagos, manda push em segundo plano.
 * Nunca lança: falha aqui não pode derrubar o envio do depoimento.
 */
export async function notifyOwnerNewFeedback(uid: string, opts: { clientName: string; rating: number; push: boolean }) {
  try {
    await adminDb().doc(`users/${uid}`).set({ inboxNewCount: FieldValue.increment(1) }, { merge: true });
  } catch (e) {
    console.error('[inbox-alert] contador', (e as Error).message);
  }
  if (!opts.push) return;
  try {
    const pushRef = adminDb().doc(`user_push/${uid}`);
    const tokens: string[] = (await pushRef.get()).data()?.tokens || [];
    if (!tokens.length) {
      await pushRef.set({ lastSend: { at: FieldValue.serverTimestamp(), skipped: 'no_tokens', kind: 'inbox-new' } }, { merge: true }).catch(() => {});
      return;
    }
    const name = String(opts.clientName || 'Um cliente').slice(0, 40);
    const message = {
      data: {
        title: '🛡️ Novo feedback no seu Inbox',
        body: `${name} deu ${opts.rating} estrela${opts.rating === 1 ? '' : 's'}. Responda rápido e recupere o cliente.`,
        link: `${SITE_URL}/private`,
        tag: 'inbox-new',
      },
    };
    let res = await getMessaging().sendEachForMulticast({ tokens, ...message, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    // Se o FCM recusar a MENSAGEM (invalid-argument em todos os aparelhos), tenta de novo só com o TTL, igual ao lembrete diário que já funciona.
    let retried = false;
    if (res.successCount === 0 && res.responses.every((r) => (r.error?.code || '').includes('invalid-argument'))) {
      retried = true;
      res = await getMessaging().sendEachForMulticast({ tokens, ...message, webpush: { headers: { TTL: '86400' } } });
    }
    // Só descarta o token quando o FCM diz que ele não existe mais. 'invalid-argument' é problema da mensagem, não do aparelho.
    const alive = tokens.filter((_, i) => {
      const code = res.responses[i].error?.code || '';
      return res.responses[i].success || !(code.includes('not-registered') || code.includes('invalid-registration-token'));
    });
    const codes = Array.from(new Set(res.responses.map((r) => r.error?.code).filter(Boolean))) as string[];
    // Diagnóstico (visível em user_push/{uid}.lastSend): quantos aparelhos receberam e por que algum falhou.
    await pushRef.set({ lastSend: { at: FieldValue.serverTimestamp(), kind: 'inbox-new', ok: res.successCount, fail: res.failureCount, codes, tokens: tokens.length, retried } }, { merge: true }).catch(() => {});
    if (res.failureCount) console.error('[inbox-alert] push falhas:', codes.join(','));
    if (alive.length !== tokens.length) await pushRef.set({ tokens: alive }, { merge: true });
  } catch (e) {
    console.error('[inbox-alert] push', (e as Error).message);
  }
}
