import { scanAccounts } from './account-jobs';
import type { Firestore, DocumentData } from 'firebase-admin/firestore';
import { Resend } from 'resend';
import { adminDb } from '@/lib/firebase-admin';
import { mailFrom } from '@/lib/mail';
import { SITE_URL } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const DAY = 86400000;
const MAX_AGE_DAYS = 14; // contas antigas sem plano não recebem lembrete

const STAGES = [
  {
    stage: 1,
    minDays: 1,
    subject: 'Falta só escolher seu plano no Proova AI',
    lead: 'Sua conta no Proova AI foi criada, mas ainda não está ativa.',
  },
  {
    stage: 2,
    minDays: 3,
    subject: 'Ainda dá tempo: 7 dias de garantia no Proova AI',
    lead: 'Sua conta continua esperando a ativação do plano.',
  },
] as const;

async function send(to: string, name: string, s: (typeof STAGES)[number], idempotencyKey: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;
  try {
    const { data, error } = await new Resend(apiKey).emails.send(
      {
        from: mailFrom('Proova AI'),
        to: [to],
        subject: s.subject,
        html: `<p>Olá${name ? `, ${escapeHtml(name.split(' ')[0])}` : ''}!</p>
<p>${s.lead} Para colocar seu link de coleta e sua página pública no ar, escolha o Starter ou o Proova AI mensal ou anual.</p>
<p><b>Garantia de 7 dias:</b> se não gostar, devolvemos 100% do valor.</p>
<p><a href="${SITE_URL}/pricing" style="background:#f97316;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold">Escolher meu plano</a></p>
<p style="color:#666;font-size:12px">Use o e-mail desta conta (${escapeHtml(to)}) no pagamento para facilitar a ativação. Se não quiser mais receber lembretes, responda este e-mail. Dúvidas: contato@useproovaai.com.br</p>`,
      },
      { idempotencyKey },
    );
    return !error && !!data?.id;
  } catch (e) {
    console.error('[pay-nudge] e-mail', (e as Error).message);
    return false;
  }
}

function nextNudge(u: DocumentData, now: number) {
  const created = u.createdAt?.toMillis?.();
  if (u.membershipStatus !== 'base' || !created || u.isAdmin || !u.email || u.planPaidAt) return;
  const ageDays = (now - created) / DAY;
  if (ageDays > MAX_AGE_DAYS || now - (u.payNudgeAt?.toMillis?.() ?? 0) < DAY) return;
  return STAGES.find((s) => s.stage > (u.payNudgeStage || 0) && ageDays >= s.minDays);
}

export async function runPayNudges(deadlineMs: number, db: Firestore = adminDb(), deliver = send) {
  let sent = 0,
    failed = 0;
  const stats = await scanAccounts(db, 'pay_nudges', ['base'], deadlineMs, async (d) => {
    if (!nextNudge(d.data(), Date.now())) return;
    const u = (await d.ref.get()).data();
    const next = u && nextNudge(u, Date.now());
    if (!u || !next) return;
    if (!(await deliver(u.email, u.name || '', next, `pay-${d.id}-${next.stage}`))) {
      failed++;
      return;
    }
    await d.ref.update({ payNudgeStage: next.stage, payNudgeAt: new Date() });
    sent++;
  });
  return { ...stats, sent, failed };
}
