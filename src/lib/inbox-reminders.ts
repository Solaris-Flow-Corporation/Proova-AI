import { findDeadTokens, getPushTokens, prunePushTokens, setPushDiag } from '@/lib/push-devices';
import { Resend } from 'resend';
import { FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '@/lib/firebase-admin';
import { mailFrom } from '@/lib/mail';
import { SITE_URL } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const HOUR = 3600000;
const STALE_AFTER_H = 24;      // crítica aberta há mais que isso entra no lembrete
const MIN_GAP_H = 47;          // no máximo 1 lembrete a cada ~2 dias por conta

function ageLabel(h: number) { return h < 48 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} dias`; }

async function pushReminder(uid: string, count: number, oldestH: number) {
  try {
    const tokens = await getPushTokens(uid);
    if (!tokens.length) return false;
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        title: `⏳ ${count} crítica${count === 1 ? '' : 's'} sem resposta`,
        body: `A mais antiga está aberta há ${ageLabel(oldestH)}. Responda hoje e recupere o cliente.`,
        link: `${SITE_URL}/private`,
        tag: 'inbox-stale',
      },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    await prunePushTokens(uid, findDeadTokens(tokens, res.responses));
    return res.successCount > 0;
  } catch (e) {
    console.error('[inbox-stale] push', (e as Error).message);
    return false;
  }
}

async function emailReminder(to: string, company: string, items: { name: string; rating: number; h: number }[]) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;
  try {
    const rows = items.slice(0, 5).map((i) => `<li><b>${escapeHtml(i.name)}</b>: ${i.rating} estrela${i.rating === 1 ? '' : 's'}, aberta há ${ageLabel(i.h)}</li>`).join('');
    await new Resend(apiKey).emails.send({
      from: mailFrom('Proova AI'),
      to: [to],
      subject: `${items.length} crítica${items.length === 1 ? '' : 's'} sem resposta no seu Inbox`,
      html: `<div style="font-family:Arial,sans-serif;max-width:540px;line-height:1.5;color:#111">
<p>Olá! Há <b>${items.length}</b> crítica${items.length === 1 ? '' : 's'} de clientes de <b>${escapeHtml(company || 'sua empresa')}</b> aguardando resposta há mais de ${STALE_AFTER_H} horas:</p>
<ul>${rows}</ul>
<p>Quanto antes você responder, maiores as chances de resolver com o cliente.</p>
<p style="margin:20px 0"><a href="${SITE_URL}/private" style="background:#f97316;color:#fff;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir meu Inbox</a></p>
<p style="color:#666;font-size:12px">Você recebe este lembrete no máximo a cada 2 dias enquanto houver críticas abertas.</p></div>`,
    });
    return true;
  } catch (e) {
    console.error('[inbox-stale] e-mail', (e as Error).message);
    return false;
  }
}

/** Lembra o dono (push + e-mail) das críticas abertas (por empresa) há mais de 24 h. Roda no cron diário. */
export async function runStaleCriticReminders(deadlineMs: number) {
  const db = adminDb();
  const users = await db.collection('businesses').where('ownerPlan', '==', 'pro').limit(500).get();
  let notified = 0;
  for (const d of users.docs) {
    if (Date.now() > deadlineMs) break;
    const u = d.data();
    if (u.ownerLocked === true) continue;
    const last = u.staleNoticeAt?.toMillis?.() ?? 0;
    if (Date.now() - last < MIN_GAP_H * HOUR) continue;
    const open = await db.collection(`businesses/${d.id}/private_feedbacks`).where('status', '==', 'new').limit(50).get();
    const stale = open.docs
      .filter((f) => f.data().archived !== true) // arquivadas saíram do Inbox: não entram no lembrete
      .map((f) => ({ name: String(f.data().userName || 'Cliente').slice(0, 40), rating: Number(f.data().rating) || 0, h: (Date.now() - (f.data().createdAt?.toMillis?.() ?? Date.now())) / HOUR }))
      .filter((i) => i.h >= STALE_AFTER_H)
      .sort((a, b) => b.h - a.h);
    if (!stale.length) continue;
    // Push e e-mail vão para a pessoa dona (o e-mail e os aparelhos ficam na conta dela).
    const owner = (await db.doc(`users/${u.ownerUid}`).get()).data();
    const pushed = await pushReminder(u.ownerUid, stale.length, stale[0].h);
    const mailed = await emailReminder(owner?.email, u.companyName, stale);
    if (pushed || mailed) {
      await d.ref.update({ staleNoticeAt: FieldValue.serverTimestamp() });
      notified++;
    }
  }
  return { checked: users.size, notified };
}
