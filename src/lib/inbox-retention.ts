import { FieldPath, FieldValue, type Firestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { legacyContacts } from './feedback-contact';
import { stars } from '@/lib/metrics';

const DAY = 86_400_000;
export const ANONYMIZE_RESOLVED_AFTER_DAYS = 90;
export const DELETE_AFTER_DAYS = 730;
const COMPANIES = 10;
const PAGE = 30; // até 300 feedbacks + 160 gravações de migração + 10 saldos e o cursor

function due(item: QueryDocumentSnapshot, now: number) {
  const f = item.data();
  const expired = (date: unknown, days: number) => {
    const ms = date instanceof Date ? date.getTime() : (date as { toMillis?: () => number })?.toMillis?.();
    return typeof ms === 'number' && ms > 0 && now - ms >= days * DAY;
  };
  if (expired(f.createdAt, DELETE_AFTER_DAYS)) return 'delete';
  if (f.status === 'resolved' && !f.anonymizedAt && expired(f.resolvedAt, ANONYMIZE_RESOLVED_AFTER_DAYS)) {
    return 'anonymize';
  }
}

/**
 * O cursor e os efeitos da página são confirmados na mesma transação.
 * A ordenação por ID permite retomar mesmo depois de excluir o último item.
 * Cada empresa do lote tem seu próprio cursor até concluir todas as páginas.
 */
export async function runInboxRetention(deadlineMs: number, db: Firestore = adminDb(), maxPages = Infinity) {
  const cursor = db.doc('cron_progress/inbox_retention');
  const byId = FieldPath.documentId();
  const result = { checked: 0, migrated: 0, anonymized: 0, deleted: 0, complete: false };
  for (let page = 0; page < maxPages && Date.now() < deadlineMs; page++) {
    const part = await db.runTransaction(async (tx) => {
      const state = (await tx.get(cursor)).data();
      const previous: { company: string; item: string; inboxDone?: boolean; contactsDone?: boolean }[] =
        state?.pending ?? [];
      let companies = db.collection('businesses').orderBy(byId).limit(COMPANIES);
      if (state?.after) companies = companies.startAfter(state.after);
      const fresh = previous.length ? null : await tx.get(companies.select());
      const group: typeof previous = fresh ? fresh.docs.map((d) => ({ company: d.id, item: '' })) : previous;
      const after = fresh ? (group.at(-1)?.company ?? '') : state!.after;
      const lastGroup = fresh ? fresh.size < COMPANIES : state!.lastGroup;
      const pending: typeof previous = [];
      const pages = await Promise.all(
        group.map(async ({ company, item, inboxDone, contactsDone }) => {
          const ref = db.collection('businesses').doc(company);
          if (!fresh && !(await tx.get(ref)).exists) return null;
          let items = ref.collection('private_feedbacks').orderBy(byId).limit(PAGE);
          if (item) items = items.startAfter(item);
          const feedbacks = inboxDone
            ? null
            : await tx.get(
                items.select('status', 'rating', 'createdAt', 'resolvedAt', 'anonymizedAt', 'archived'),
              );
          const contacts = state?.migrationDone || contactsDone ? null : await legacyContacts(tx, ref);
          return { feedbacks, contacts };
        }),
      );
      const now = Date.now();
      let checked = 0,
        migrated = 0,
        deleted = 0,
        anonymized = 0;
      const writes: (() => void)[] = [];
      for (const [i, entry] of pages.entries()) {
        if (!entry) continue;
        const { feedbacks, contacts } = entry;
        if (contacts) {
          writes.push(...contacts.writes);
          migrated += contacts.writes.length;
        }
        const company = group[i].company;
        const biz = db.collection('businesses').doc(company);
        const updates: Record<string, number | FieldValue> = {};
        const ratings = new Map<number, number>();
        let removedOpen = 0;
        for (const doc of feedbacks?.docs ?? []) {
          const action = due(doc, now);
          if (action === 'delete') {
            const star = stars(doc.get('rating'));
            if (star) ratings.set(star, (ratings.get(star) ?? 0) + 1);
            if (doc.get('status') === 'new' && doc.get('archived') !== true) removedOpen++;
            writes.push(() => tx.delete(doc.ref));
            deleted++;
          } else if (action === 'anonymize') {
            writes.push(() =>
              tx.update(doc.ref, {
                userName: 'Cliente',
                userEmail: FieldValue.delete(),
                contactInfo: FieldValue.delete(),
                contactAt: FieldValue.delete(),
                hasContact: false,
                anonymizedAt: FieldValue.serverTimestamp(),
              }),
            );
            anonymized++;
          }
        }
        for (const [star, n] of ratings) updates[`purgedRatings.${star}`] = FieldValue.increment(n);
        if (removedOpen) {
          const open = biz.collection('private_feedbacks').where('status', '==', 'new');
          const total = (await tx.get(open.count())).data().count;
          const archived = (await tx.get(open.where('archived', '==', true).count())).data().count;
          updates.inboxNewCount = total - archived - removedOpen;
        }
        if (Object.keys(updates).length) writes.push(() => tx.update(biz, updates));
        if (feedbacks?.size === PAGE || contacts?.more) {
          pending.push({
            company,
            item: feedbacks?.docs.at(-1)?.id ?? '',
            inboxDone: feedbacks?.size !== PAGE,
            contactsDone: !contacts?.more,
          });
        } else checked++;
      }
      for (const write of writes) write();
      const complete = !pending.length && lastGroup;
      tx.set(cursor, {
        after: complete ? '' : after,
        pending,
        lastGroup,
        migrationDone: state?.migrationDone === true || complete,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { checked, migrated, anonymized, deleted, complete };
    });
    result.checked += part.checked;
    result.migrated += part.migrated;
    result.deleted += part.deleted;
    result.anonymized += part.anonymized;
    result.complete = part.complete;
    if (part.complete) break;
  }
  return result;
}
