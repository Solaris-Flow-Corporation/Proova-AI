import { findDeadTokens, getPushTokens, prunePushTokens } from '@/lib/push-devices';
import { expireDueTrials, reviewReminders } from '@/lib/account-jobs';
import { NextResponse } from 'next/server';
import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '@/lib/firebase-admin';
import { safeEqual } from '@/lib/reviews/sync';
import { SITE_URL } from '@/lib/site';
import { runRenewalNotices } from '@/lib/plan-renewal';
import { runStaleCriticReminders } from '@/lib/inbox-reminders';
import { runInboxRetention } from '@/lib/inbox-retention';
import { runPayNudges } from '@/lib/pay-nudge';

export const maxDuration = 60;

// Mensagens rotativas (uma por dia da semana) para o lembrete não ficar repetitivo.
const MSGS = [
  {
    title: '⭐ Já pediu avaliação hoje?',
    body: 'Quem acabou de ser atendido é quem mais avalia. Envie seu link de coleta agora.',
  },
  {
    title: '📲 1 minuto, 1 depoimento',
    body: 'Mande o link de coleta para o último paciente atendido. Leva menos de 1 minuto para ele responder.',
  },
  {
    title: '💬 Prova social não cai do céu',
    body: 'Peça uma avaliação hoje: copie seu link de coleta e envie no WhatsApp.',
  },
  {
    title: '🏆 Seus pacientes confiam em você',
    body: 'Transforme isso em depoimento. Envie o link de coleta para quem foi atendido hoje.',
  },
  {
    title: '🚀 Pequeno hábito, grande reputação',
    body: 'Todo dia 1 pedido de avaliação. Abra o Proova AI e compartilhe seu link.',
  },
];

/**
 * Vercel Cron diário, 09h (Fortaleza). Authorization: Bearer CRON_SECRET.
 * Todo dia: avisos de renovação do plano. De segunda a sexta: lembrete de pedir avaliação.
 * (A Hobby só permite 2 crons, por isso as duas tarefas dividem esta rota.)
 */
export async function GET(req: Request) {
  const t0 = Date.now();
  const auth = req.headers.get('authorization') || '';
  if (!safeEqual(auth.replace(/^Bearer /, ''), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  let renewals: any = null;
  try {
    renewals = await runRenewalNotices(t0 + 25_000);
  } catch (e) {
    console.error('[cron renewal]', (e as Error).message);
  }
  let payNudges: any = null;
  try {
    payNudges = await runPayNudges(t0 + 40_000);
  } catch (e) {
    console.error('[cron pay-nudge]', (e as Error).message);
  }
  let staleCritics: any = null;
  try {
    staleCritics = await runStaleCriticReminders(t0 + 45_000);
  } catch (e) {
    console.error('[cron stale]', (e as Error).message);
  }
  let retention: any = null;
  try {
    retention = await runInboxRetention(t0 + 52_000);
  } catch (e) {
    console.error('[cron retention]', (e as Error).message);
  }
  // Encerra testes vencidos (rede de segurança: o painel também encerra ao abrir).
  let trialsExpired = 0;
  let trials = null;
  try {
    trials = await expireDueTrials(adminDb(), t0 + 55_000);
    trialsExpired = trials.expired;
  } catch (e) {
    console.error('[cron trial]', (e as Error).message);
  }
  const dow = new Date().getUTCDay(); // 0 = domingo, 6 = sábado
  if (dow === 0 || dow === 6)
    return NextResponse.json({
      ok: true,
      renewals,
      reminders: 'weekend_skip',
      trialsExpired,
      trials,
      staleCritics,
      retention,
      payNudges,
    });
  const msg = MSGS[new Date().getUTCDate() % MSGS.length];
  let sent = 0,
    noTokens = 0,
    failed = 0;
  const reminders = await reviewReminders(
    adminDb(),
    t0 + 58_000,
    async (uid) => {
      const tokens = await getPushTokens(uid);
      if (!tokens.length) {
        noTokens++;
        return 0;
      }
      const res = await getMessaging().sendEachForMulticast({
        tokens,
        data: { ...msg, link: `${SITE_URL}/dash`, tag: 'review-reminder' },
        webpush: { headers: { TTL: '43200' } },
      });
      sent += res.successCount;
      failed += res.failureCount;
      await prunePushTokens(uid, findDeadTokens(tokens, res.responses));
      return res.successCount;
    },
    t0,
  );
  return NextResponse.json({
    ok: true,
    sent,
    noTokens,
    failed,
    reminders,
    renewals,
    staleCritics,
    retention,
    payNudges,
  });
}
