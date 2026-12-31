import { findDeadTokens, getPushTokens, prunePushTokens, setPushDiag } from '@/lib/push-devices';
import { getMessaging } from 'firebase-admin/messaging';
import { inboxUrl } from '@/lib/site';

/** A crítica e o contador já foram gravados juntos antes do push. */
export async function notifyOwnerNewFeedback(uid: string, businessId: string, opts: { clientName: string; rating: number; push: boolean }) {
  if (!opts.push) return;
  try {
    const tokens = await getPushTokens(uid);
    if (!tokens.length) {
      await setPushDiag(uid, { skipped: 'no_tokens', kind: 'inbox-new' });
      return;
    }
    const name = String(opts.clientName || 'Um cliente').slice(0, 40);
    const message = {
      data: {
        title: '🛡️ Novo feedback no seu Inbox',
        body: `${name} deu ${opts.rating} estrela${opts.rating === 1 ? '' : 's'}. Responda rápido e recupere o cliente.`,
        link: inboxUrl(businessId),
        tag: `inbox-new-${businessId}`,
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
    const codes = Array.from(new Set(res.responses.map((r) => r.error?.code).filter(Boolean))) as string[];
    // Diagnóstico (visível em users/{uid}/devices/_diag): quantos aparelhos receberam e por que algum falhou.
    await setPushDiag(uid, { kind: "inbox-new", ok: res.successCount, fail: res.failureCount, codes, tokens: tokens.length, retried });
    if (res.failureCount) console.error('[inbox-alert] push falhas:', codes.join(','));
    await prunePushTokens(uid, findDeadTokens(tokens, res.responses, { invalidArgument: false }));
  } catch (e) {
    console.error('[inbox-alert] push', (e as Error).message);
  }
}
