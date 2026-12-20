import { Resend } from 'resend';
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import { mailFrom } from '@/lib/mail';
import { SITE_URL } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const PLAN_NAME: Record<string, string> = { starter: 'Starter', gold: 'Proova AI (mensal)', enterprise: 'Proova AI (anual)' };

/**
 * E-mail de boas-vindas depois do pagamento: confirma o plano e leva a pessoa a finalizar a configuração.
 * Enviado uma única vez por conta (welcomeEmailSentAt). Nunca bloqueia o webhook: falhas só vão para o log.
 */
export async function sendWelcomeEmailOnce(userRef: DocumentReference, plan: string): Promise<boolean> {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    const plano = PLAN_NAME[plan];
    if (!apiKey || !plano) return false;
    const u = (await userRef.get()).data();
    if (!u?.email || u.welcomeEmailSentAt) return false;

    const first = String(u.name || '').trim().split(/\s+/)[0];
    const step = (n: number, title: string, text: string) =>
      `<tr><td style="vertical-align:top;padding:8px 12px 8px 0"><div style="width:26px;height:26px;border-radius:13px;background:#f97316;color:#fff;text-align:center;line-height:26px;font-weight:bold;font-size:13px">${n}</div></td>
<td style="padding:8px 0"><b>${title}</b><br><span style="color:#555">${text}</span></td></tr>`;

    await new Resend(apiKey).emails.send({
      from: mailFrom('Proova AI'),
      to: [u.email],
      subject: 'Pagamento confirmado: finalize a configuração da sua conta',
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#111;line-height:1.5">
<p>Olá${first ? `, ${escapeHtml(first)}` : ''}! 🎉</p>
<p>Seu pagamento foi confirmado e o plano <b>Proova AI ${escapeHtml(plano)}</b> já está ativo. Falta pouco para colocar sua coleta de avaliações no ar:</p>
<table style="border-collapse:collapse;width:100%">
${step(1, 'Informe a localização e o link do Google Maps', 'No painel, abra a configuração de localização, informe cidade e UF e escolha sua empresa. Com o perfil vinculado, todos os clientes recebem o convite opcional para avaliar no Google, independentemente da nota.')}
${step(2, 'Compartilhe o link de coleta', 'Copie o link ou imprima o QR Code do cartaz de balcão para os clientes avaliarem em 1 minuto.')}
${step(3, 'Revise sua página pública', 'Escolha quais depoimentos aparecem e use o link na bio do Instagram.')}
${step(4, 'Ative os avisos no celular', 'Receba na hora as novas críticas privadas e os lembretes para pedir avaliações.')}
</table>
<p style="margin:22px 0"><a href="${SITE_URL}/dash" style="background:#f97316;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Finalizar configuração</a></p>
<p style="color:#555;font-size:13px">Você tem <b>7 dias de garantia</b> com reembolso integral. Se precisar de ajuda, responda este e-mail ou escreva para contato@useproovaai.com.br.</p>
</div>`,
    });
    await userRef.update({ welcomeEmailSentAt: FieldValue.serverTimestamp() });
    return true;
  } catch (e) {
    console.error('[welcome-email]', (e as Error).message);
    return false;
  }
}
