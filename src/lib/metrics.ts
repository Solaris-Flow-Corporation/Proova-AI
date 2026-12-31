import { ppPlanOf } from './pp-plans';
import { isAccessLocked } from './trial';
import type { Period } from './dashboard-feed';

const DAY = 86_400_000;
const BRT = 3 * 3_600_000;

// Dias civis no horário de Brasília (UTC−3), inclusive hoje, também no servidor.
export function metricsStart(now: number, days: number) {
  return Math.floor((now - BRT) / DAY) * DAY + BRT - (days - 1) * DAY;
}

type Review = { createdAt?: { toMillis?: () => number }; status?: string; rating?: unknown };

export function stars(value: unknown) {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0;
}

export function metricsFor(
  testimonials: Review[], inbox: Review[], period: Period,
  purged: Record<string, number> = {}, now = Date.now(),
) {
  const days = period === '7' ? 7 : 30;
  const start = metricsStart(now, days);
  const chartData = Array.from({ length: days }, (_, i) => {
    const [, month, day] = new Date(start + i * DAY).toISOString().slice(0, 10).split('-');
    return { date: day + '/' + month, count: 0 };
  });
  const counts = [0, 0, 0, 0, 0, 0];
  let total = 0;
  function add(review: Review, isPublic: boolean) {
    const ms = review.createdAt?.toMillis?.();
    if (ms == null || !Number.isFinite(ms) || ms > now || (period !== 'all' && ms < start)) return;
    if (isPublic) {
      total++;
      if (ms >= start) chartData[Math.floor((ms - start) / DAY)].count++;
    }
    const rating = stars(review.rating);
    if (rating) counts[rating]++;
  }
  for (const item of testimonials) if (item.status === 'approved') add(item, true);
  for (const item of inbox) add(item, false);
  if (period === 'all') {
    for (let i = 1; i <= 5; i++) {
      const n = Number(purged[i]);
      if (Number.isSafeInteger(n) && n > 0) counts[i] += n;
    }
  }
  const rated = counts.reduce((a, b) => a + b, 0);
  const sum = counts.reduce((a, n, i) => a + n * i, 0);
  const pieData = [
    { name: '5 Estrelas', value: counts[5], color: 'hsl(var(--primary))' },
    { name: '4 Estrelas', value: counts[4], color: 'rgba(249, 115, 22, 0.6)' },
    { name: '3 Estrelas ou menos', value: counts[3] + counts[2] + counts[1], color: 'rgba(249, 115, 22, 0.2)' },
  ].filter(d => d.value > 0);
  return { total, avgRating: rated ? (sum / rated).toFixed(1).replace('.', ',') : '—', chartData, pieData };
}

export function parseBaseline(rating: string, count: string) {
  const r = Number(rating.trim().replace(',', '.'));
  const c = Number(count);
  if (!/^\d([.,]\d)?$/.test(rating.trim()) || r < 1 || r > 5 ||
      !/^\d+$/.test(count.trim()) || !Number.isSafeInteger(c)) return null;
  return { googleRating: r, googleReviewCount: c };
}

export function weeklyGrowth(current: number, previous: number) {
  return previous ? Math.round(((current - previous) / previous) * 100) : null;
}

type Baseline = { googleRating: number; googleReviewCount: number; placeId?: string | null };

export function baselineFor(records: Record<string, Baseline> | undefined, id: string, placeId?: string) {
  const saved = records?.[id];
  return saved && (!saved.placeId || saved.placeId === placeId) ? saved : null;
}

export function canSendReport(person: Record<string, any> | null | undefined) {
  return ppPlanOf(person?.membershipStatus) === 'pro' && !isAccessLocked(person);
}
