import { isReviewExpired } from './reviews/types';
import type { FeedState } from './dashboard-feed';

export function socialCards(proova: FeedState['rows'], google: FeedState['rows'], place?: string | null) {
  const reviews = google.filter(r =>
    place && r.placeId === place && [4, 5].includes(Number(r.rating)) &&
    typeof r.text === 'string' && r.text.trim() && !isReviewExpired(r)
  ).map(r => ({
    id: 'google:' + r.id, userName: r.authorName || 'Cliente Google',
    text: r.text, rating: r.rating, source: 'google',
  }));
  return [...reviews, ...proova.map(t => ({ ...t, id: 'proova:' + t.id }))];
}

export function matchesCard(card: Record<string, unknown>, search: string) {
  const term = search.trim().toLowerCase();
  return !term || [card.userName, card.text].some(value => String(value ?? '').toLowerCase().includes(term));
}
