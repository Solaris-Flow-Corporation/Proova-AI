import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';

const DAY = 86400000;
export const ANONYMIZE_RESOLVED_AFTER_DAYS = 90;   // crítica resolvida: apaga nome/e-mail/contato do cliente
export const DELETE_AFTER_DAYS = 730;              // qualquer crítica: apaga de vez (24 meses)

/**
 * Retenção do Inbox privado (LGPD: guardar dados pessoais só pelo tempo necessário):
 *  - resolvida há mais de 90 dias → remove os dados pessoais do cliente (fica nota, texto e motivos);
 *  - criada há mais de 24 meses → exclui (a estrela continua na nota média, via contador anônimo `purgedRatings` da empresa).
 * Roda no cron diário, com limite de tempo.
 */
export async function runInboxRetention(deadlineMs: number) {
  const db = adminDb();
  const users = await db.collection('businesses').limit(500).get();
  let anonymized = 0, deleted = 0;
  for (const u of users.docs) {
    if (Date.now() > deadlineMs) break;
    const snap = await db.collection(`businesses/${u.id}/private_feedbacks`).orderBy('createdAt', 'asc').limit(200).get();
    for (const d of snap.docs) {
      const f = d.data();
      const created = f.createdAt?.toMillis?.() ?? 0;
      if (created && Date.now() - created > DELETE_AFTER_DAYS * DAY) {
        // A nota não se perde: antes de apagar, soma a estrela no contador anônimo `purgedRatings` da empresa (só números, sem dados do cliente).
        // O lote garante que a exclusão e a contagem acontecem juntas.
        const star = Math.round(Number(f.rating));
        const batch = db.batch();
        if (star >= 1 && star <= 5) batch.update(db.doc(`businesses/${u.id}`), { [`purgedRatings.${star}`]: FieldValue.increment(1) });
        batch.delete(d.ref);
        await batch.commit();
        deleted++;
        continue;
      }
      const resolvedAt = f.resolvedAt?.toMillis?.() ?? 0;
      if (f.status === 'resolved' && !f.anonymizedAt && resolvedAt && Date.now() - resolvedAt > ANONYMIZE_RESOLVED_AFTER_DAYS * DAY) {
        await d.ref.update({ userName: 'Cliente', userEmail: FieldValue.delete(), contactInfo: FieldValue.delete(), contactAt: FieldValue.delete(), anonymizedAt: FieldValue.serverTimestamp() });
        anonymized++;
      }
    }
  }
  return { checked: users.size, anonymized, deleted };
}
