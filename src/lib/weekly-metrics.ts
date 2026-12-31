import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { metricsFor, metricsStart, weeklyGrowth } from './metrics';

export async function weeklyMetrics(db: Firestore, businessId: string, now = Date.now()) {
  const start = Timestamp.fromMillis(metricsStart(now, 7));
  const end = Timestamp.fromMillis(now);
  const ref = db.collection(`businesses/${businessId}/testimonials`);
  const [current, previous, inbox] = await Promise.all([
    ref.where('createdAt', '>=', start).where('createdAt', '<=', end).orderBy('createdAt', 'desc').get(),
    ref.where('createdAt', '>=', Timestamp.fromMillis(metricsStart(now, 14))).where('createdAt', '<', start).get(),
    db.collection(`businesses/${businessId}/private_feedbacks`)
      .where('createdAt', '>=', start).where('createdAt', '<=', end).get(),
  ]);
  const currentDocs = current.docs.map(d => d.data()).filter(d => d.status === 'approved');
  const privateDocs = inbox.docs.map(d => d.data());
  const { total: currentCount, avgRating: avgRatingWeek } = metricsFor(currentDocs, privateDocs, '7', {}, now);
  const growth = weeklyGrowth(currentCount, previous.docs.filter(d => d.data().status === 'approved').length);
  return { currentDocs, privateDocs, currentCount, avgRatingWeek, growth };
}
