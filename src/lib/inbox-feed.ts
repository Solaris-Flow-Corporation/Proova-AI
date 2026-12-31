import { collection, query, where, Timestamp, type Firestore } from 'firebase/firestore';

export function inboxQueries(db: Firestore, businessId: string, history: boolean, now: number) {
  const inbox = collection(db, 'businesses', businessId, 'private_feedbacks');
  // As abertas antigas continuam visíveis. Só traz as resolvidas antigas ao consultar o histórico.
  return history
    ? [inbox]
    : [
        query(inbox, where('status', '==', 'new')),
        query(inbox, where('createdAt', '>=', Timestamp.fromMillis(now - 30 * 86400000))),
      ];
}

export type InboxRow = Record<string, any> & { id: string };
export function mergeInbox(groups: InboxRow[][]) {
  const unique = new Map<string, InboxRow>();
  for (const rows of groups) for (const row of rows) unique.set(row.id, row);
  return [...unique.values()]
    .filter((row) => row.archived !== true)
    .sort(
      (a, b) =>
        (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0) || b.id.localeCompare(a.id),
    );
}
