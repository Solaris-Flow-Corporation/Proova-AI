import { createHash } from 'node:crypto';
import { FieldPath, Timestamp, type Firestore, type DocumentReference } from 'firebase-admin/firestore';
import { nextSearchAt, reviewDay } from './refresh-window';
import { AUTO_FETCH_PLANS } from './types';

const HOUR = 3600000;
const DAY = 24 * HOUR;
export const REVIEW_QUEUE = 'review_queue';

export function eligible(biz?: Record<string, unknown>) {
  return (
    !!biz &&
    (AUTO_FETCH_PLANS as readonly unknown[]).includes(biz.ownerPlan) &&
    !biz.ownerLocked &&
    !biz.isDemo &&
    typeof biz.googlePlaceId === 'string' &&
    !!biz.googlePlaceId.trim()
  );
}

// Uma hora estável por empresa. O cron pode atrasar, mas horários vencidos continuam na fila.
export function scheduledAt(id: string, now: number, usedToday = false, last = 0) {
  const hour = createHash('sha256').update(id).digest().readUInt32BE(0) % 24;
  let at = Math.floor(now / DAY) * DAY + hour * HOUR;
  if (at < now) at += DAY;
  if (usedToday && reviewDay(at) === reviewDay(now)) at += DAY;
  return Math.max(at, nextSearchAt(last, 'automatic'));
}

export function scheduleCompany(
  writer: {
    set(ref: DocumentReference, data: { dueAt: Timestamp }, options: { merge: true }): unknown;
    delete(ref: DocumentReference): unknown;
  },
  db: Firestore,
  id: string,
  biz: Record<string, unknown>,
) {
  const ref = db.collection(REVIEW_QUEUE).doc(id);
  if (eligible(biz))
    writer.set(ref, { dueAt: Timestamp.fromMillis(scheduledAt(id, Date.now())) }, { merge: true });
  else writer.delete(ref);
}

// Migra empresas existentes por páginas. Repara vínculos ausentes semanalmente sem
// sobrescrever tarefas atrasadas, reservas ou retentativas durante a paginação.
export async function seedQueue(db: Firestore, now: number) {
  const cursor = db.doc('review_queue_meta/seed');
  const size = 300;
  return db.runTransaction(async (tx) => {
    const state = await tx.get(cursor);
    if (state.get('resumeAt')?.toMillis() > now) return 0;
    let q = db
      .collection('businesses')
      .where('ownerPlan', 'in', [...AUTO_FETCH_PLANS])
      .orderBy(FieldPath.documentId())
      .select('ownerPlan', 'ownerLocked', 'isDemo', 'googlePlaceId')
      .limit(size);
    if (state.get('after')) q = q.startAfter(state.get('after'));
    const page = await tx.get(q);
    const refs = page.docs
      .filter((d) => eligible(d.data()))
      .map((d) => db.collection(REVIEW_QUEUE).doc(d.id));
    const missing = refs.length ? (await tx.getAll(...refs)).filter((d) => !d.exists) : [];
    for (const d of missing) tx.create(d.ref, { dueAt: Timestamp.fromMillis(scheduledAt(d.id, now)) });
    tx.set(
      cursor,
      page.size === size
        ? { after: page.docs[size - 1].id }
        : { resumeAt: Timestamp.fromMillis(now + 7 * DAY) },
    );
    return missing.length;
  });
}
