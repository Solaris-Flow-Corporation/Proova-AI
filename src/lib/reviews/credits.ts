import { FieldValue, Timestamp, type Firestore, type DocumentReference } from 'firebase-admin/firestore';

// Se a função for interrompida depois da reserva, o cron devolve o crédito
// ao mês original. A remoção da reserva e o estorno são indivisíveis.
export async function recoverReviewCredits(db: Firestore) {
  const expired = await db
    .collection('review_ai_holds')
    .where('expiresAt', '<=', Timestamp.now())
    .limit(30)
    .get();
  for (const doc of expired.docs) {
    await db.runTransaction(async (tx) => {
      const hold = await tx.get(doc.ref);
      if (!hold.exists) return;
      const review: DocumentReference = hold.get('review');
      const usage: DocumentReference = hold.get('usage');
      const item = await tx.get(review);
      if (item.get('runId') === hold.get('runId') && item.get('aiPending')) {
        tx.update(review, { aiPending: false });
      }
      tx.update(usage, { aiReplies: FieldValue.increment(-1) });
      tx.delete(doc.ref);
    });
  }
}
