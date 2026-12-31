import { findDeadTokens, getPushTokens, prunePushTokens, setPushDiag } from '@/lib/push-devices';
import { Resend } from 'resend';
import { FieldPath, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { adminDb } from '@/lib/firebase-admin';
import { mailFrom } from '@/lib/mail';
import { inboxUrl } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const HOUR = 3600000;
const STALE_AFTER_H = 24; // crítica aberta há mais que isso entra no lembrete
const MIN_GAP_H = 47; // no máximo 1 lembrete a cada ~2 dias por conta

function ageLabel(h: number) {
  return h < 48 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} dias`;
}

async function pushReminder(businessId: string, uid: string, count: number, oldestH: number) {
  try {
    const tokens = await getPushTokens(uid);
    if (!tokens.length) return false;
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      data: {
        title: `⏳ ${count} crítica${count === 1 ? '' : 's'} sem resposta`,
        body: `A mais antiga está aberta há ${ageLabel(oldestH)}. Responda hoje e recupere o cliente.`,
        link: inboxUrl(businessId),
        tag: `inbox-stale-${businessId}`,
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

async function emailReminder(
  businessId: string,
  to: string,
  company: string,
  items: { name: string; rating: number; h: number }[],
) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;
  try {
    const rows = items
      .slice(0, 5)
      .map(
        (i) =>
          `<li><b>${escapeHtml(i.name)}</b>: ${i.rating} estrela${i.rating === 1 ? '' : 's'}, aberta há ${ageLabel(i.h)}</li>`,
      )
      .join('');
    const { error } = await new Resend(apiKey).emails.send({
      from: mailFrom('Proova AI'),
      to: [to],
      subject: `${items.length} crítica${items.length === 1 ? '' : 's'} sem resposta no seu Inbox`,
      html: `<div style="font-family:Arial,sans-serif;max-width:540px;line-height:1.5;color:#111">
<p>Olá! Há <b>${items.length}</b> crítica${items.length === 1 ? '' : 's'} de clientes de <b>${escapeHtml(company || 'sua empresa')}</b> aguardando resposta há mais de ${STALE_AFTER_H} horas:</p>
<ul>${rows}</ul>
<p>Quanto antes você responder, maiores as chances de resolver com o cliente.</p>
<p style="margin:20px 0"><a href="${inboxUrl(businessId)}" style="background:#f97316;color:#fff;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir meu Inbox</a></p>
<p style="color:#666;font-size:12px">Você recebe este lembrete no máximo a cada 2 dias enquanto houver críticas abertas.</p></div>`,
    });
    return !error;
  } catch (e) {
    console.error('[inbox-stale] e-mail', (e as Error).message);
    return false;
  }
}

async function deliver(businessId: string, uid: string, company: string, stale: Stale[]) {
  const owner = (await adminDb().doc(`users/${uid}`).get()).data();
  const [pushed, mailed] = await Promise.all([
    pushReminder(businessId, uid, stale.length, stale[0].h),
    emailReminder(businessId, owner?.email, company, stale),
  ]);
  return pushed || mailed;
}

type Stale = { name: string; rating: number; h: number };

/** Continua a partir da última empresa verificada quando o cron atinge o prazo. */
export async function runStaleCriticReminders(deadlineMs: number, db: Firestore = adminDb(), send = deliver) {
  const cursor = db.doc('cron_progress/inbox_stale');
  let after = (await cursor.get()).get('after') as string | null;
  let checked = 0,
    notified = 0;
  const companies = db
    .collection('businesses')
    .where('ownerPlan', '==', 'pro')
    .orderBy(FieldPath.documentId())
    .select('ownerUid', 'ownerLocked', 'companyName', 'staleNoticeAt')
    .limit(40);
  while (Date.now() < deadlineMs) {
    const batch = await (after ? companies.startAfter(after) : companies).get();
    for (const d of batch.docs) {
      if (Date.now() >= deadlineMs) break;
      const u = d.data();
      checked++;
      after = d.id;
      if (
        u.ownerLocked ||
        !u.ownerUid ||
        Date.now() - (u.staleNoticeAt?.toMillis?.() ?? 0) < MIN_GAP_H * HOUR
      )
        continue;
      try {
        const open = await d.ref
          .collection('private_feedbacks')
          .where('status', '==', 'new')
          .select('archived', 'createdAt', 'userName', 'rating')
          .get();
        const stale = open.docs
          .filter((f) => f.get('archived') !== true)
          .map((f) => ({
            name: String(f.get('userName') || 'Cliente').slice(0, 40),
            rating: Number(f.get('rating')) || 0,
            h: (Date.now() - (f.get('createdAt')?.toMillis?.() ?? Date.now())) / HOUR,
          }))
          .filter((i) => i.h >= STALE_AFTER_H)
          .sort((a, b) => b.h - a.h);
        if (!stale.length) continue;
        // Uma segunda execução do cron não deve enviar enquanto a primeira aguarda o provedor.
        const reserved = await db.runTransaction(async (tx) => {
          const current = (await tx.get(d.ref)).data();
          if (
            !current ||
            current.ownerLocked ||
            current.ownerPlan !== 'pro' ||
            current.ownerUid !== u.ownerUid ||
            Date.now() - (current.staleNoticeAt?.toMillis?.() ?? 0) < MIN_GAP_H * HOUR ||
            current.staleNoticePendingUntil?.toMillis?.() > Date.now()
          )
            return false;
          tx.update(d.ref, { staleNoticePendingUntil: new Date(Date.now() + 120000) });
          return true;
        });
        if (!reserved) continue;
        const sent = await send(d.id, u.ownerUid, u.companyName, stale);
        await d.ref.update({
          staleNoticePendingUntil: FieldValue.delete(),
          ...(sent ? { staleNoticeAt: FieldValue.serverTimestamp() } : {}),
        });
        if (sent) notified++;
      } catch (e) {
        console.error('[inbox-stale]', d.id, (e as Error).message);
      }
    }
    const done = batch.empty || (batch.size < 40 && batch.docs.at(-1)?.id === after);
    await cursor.set({ after: done ? null : after });
    if (done) break;
  }
  return { checked, notified };
}
