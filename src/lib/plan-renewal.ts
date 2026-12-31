import { scanAccounts } from './account-jobs';
import type { Firestore, DocumentData } from 'firebase-admin/firestore';
import { daysUntilRenewal, renewalDate } from './billing/renewal';
import { findDeadTokens, getPushTokens, prunePushTokens } from '@/lib/push-devices';
import { Resend } from 'resend';
import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '@/lib/firebase-admin';
import { mailFrom } from '@/lib/mail';
import { SITE_URL } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const PLAN_NAME: Record<string, string> = { starter: 'Starter', gold: 'Mensal', enterprise: 'Anual' };
function fmtDate(ms: number) {
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Fortaleza',
  });
}
function daysWord(n: number) {
  return n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
}

async function sendEmail(to: string, plan: string, days: number, dateStr: string, idempotencyKey: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;
  try {
    const { data, error } = await new Resend(apiKey).emails.send(
      {
        from: mailFrom('Proova AI'),
        to: [to],
        subject: `Sua assinatura Proova AI ${plan} será renovada ${daysWord(days)}`,
        html: `<p>Olá!</p>
<p>Sua assinatura <b>Proova AI ${escapeHtml(plan)}</b> será renovada <b>${daysWord(days)}</b> (<b>${dateStr}</b>).</p>
<p>Confira se há saldo ou limite disponível no meio de pagamento cadastrado, para evitar pendências e a interrupção dos recursos do seu plano.</p>
<p><a href="${SITE_URL}/settings" style="background:#f97316;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold">Ver minha assinatura</a></p>
<p style="color:#666;font-size:12px">Se você já cancelou a assinatura ou ela foi renovada, desconsidere este aviso. Dúvidas: contato@useproovaai.com.br</p>`,
      },
      { idempotencyKey },
    );
    return !error && !!data?.id;
  } catch (e) {
    console.error('[renewal] e-mail', (e as Error).message);
    return false;
  }
}

async function sendPush(uid: string, plan: string, days: number, dateStr: string) {
  try {
    const tokens = await getPushTokens(uid);
    if (!tokens.length) return false;
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        title: `💳 Sua assinatura ${plan} renova ${daysWord(days)}`,
        body: `Cobrança prevista para ${dateStr}. Confira o saldo ou limite do seu meio de pagamento para evitar pendências.`,
        link: `${SITE_URL}/settings`,
        tag: 'plan-renewal',
      },
      webpush: { headers: { TTL: '86400' } },
    });
    await prunePushTokens(uid, findDeadTokens(tokens, res.responses));
    return res.successCount > 0;
  } catch (e) {
    console.error('[renewal] push', (e as Error).message);
    return false;
  }
}

function notice(u: DocumentData, now: number) {
  const r = renewalDate(u);
  if (!PLAN_NAME[u.membershipStatus] || !r || r.estimated || r.ms <= now) return;
  const days = daysUntilRenewal(r.ms, now);
  if (days < 0 || days > 3) return;
  const stage = days <= 1 ? 1 : 3;
  if (u.renewalNoticeFor === r.ms && u.renewalNoticeStage <= stage) return;
  return { ms: r.ms, stage, days, plan: PLAN_NAME[u.membershipStatus] };
}

export async function runRenewalNotices(
  deadlineMs: number,
  db: Firestore = adminDb(),
  email = sendEmail,
  push = sendPush,
) {
  let notified = 0,
    failed = 0,
    skipped = 0;
  const stats = await scanAccounts(db, 'renewals', Object.keys(PLAN_NAME), deadlineMs, async (d) => {
    if (!notice(d.data(), Date.now())) {
      skipped++;
      return;
    }
    const u = (await d.ref.get()).data();
    const due = u && notice(u, Date.now());
    if (!u || !due) {
      skipped++;
      return;
    }
    const { ms, stage, days, plan } = due;
    const dateStr = fmtDate(ms);
    const [mailed, pushed] = await Promise.all([
      email(u.email || '', plan, days, dateStr, `renew-${d.id}-${ms}-${stage}`),
      push(d.id, plan, days, dateStr),
    ]);
    if (!mailed && !pushed) {
      failed++;
      return;
    }
    await d.ref.update({ renewalNoticeFor: ms, renewalNoticeStage: stage });
    notified++;
  });
  return { ...stats, notified, failed, skipped };
}
