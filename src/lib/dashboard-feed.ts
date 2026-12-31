import {
  collection,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { REVIEW_RETENTION_MS } from './reviews/types';

export type Period = '7' | '30' | 'all';
export const PAGE_SIZE = 15;

export function dashboardQueries(
  db: Firestore,
  id: string,
  place: string | undefined,
  period: Period,
  now: number,
) {
  const since = period === 'all' ? 0 : now - Number(period) * 86400000;
  const testimonials = collection(db, 'businesses', id, 'testimonials');
  const proova = query(
    testimonials,
    where('status', '==', 'approved'),
    where('createdAt', '>=', Timestamp.fromMillis(since)),
    orderBy('createdAt', 'desc'),
  );
  const google = place
    ? query(
        collection(db, 'businesses', id, 'googleReviews'),
        where('placeId', '==', place),
        where(
          'fetchedAt',
          period === '7' ? '>=' : '>',
          Timestamp.fromMillis(Math.max(since, now - REVIEW_RETENTION_MS)),
        ),
        orderBy('fetchedAt', 'desc'),
      )
    : null;
  const awaiting = google && query(google, where('status', 'in', ['pending', 'copied']));
  return { proova, google, awaiting, inbox: query(testimonials, where('status', '==', 'pending')) };
}

async function count(q: Query | null) {
  if (!q) return 0;
  try {
    return (await getCountFromServer(q)).data().count;
  } catch (error) {
    console.error('[dashboard] Contagem indisponível', error);
    return null;
  }
}
export async function dashboardCounts(q: ReturnType<typeof dashboardQueries>) {
  const answered = (src: Query | null) => src && query(src, where('aiReply', '>', ''), orderBy('aiReply'));
  const [proova, google, awaiting, a, b, inbox] = await Promise.all([
    count(q.proova),
    count(q.google),
    count(q.awaiting),
    count(answered(q.proova)),
    count(answered(q.google)),
    count(q.inbox),
  ]);
  return { proova, google, awaiting, answered: a === null || b === null ? null : a + b, inbox };
}

export type FeedState = {
  revision: number;
  rows: Array<Record<string, any>>;
  more: boolean;
  loading: boolean;
  error: boolean;
};
export const emptyFeed: FeedState = { revision: 0, rows: [], more: false, loading: false, error: false };

// Cada página usa o documento inteiro como cursor, inclusive o ID em caso de empate.
// Se a fronteira mudar (nova avaliação ou resposta), refaz apenas as páginas afetadas.
export function watchPages(source: Query, publish: (state: FeedState) => void) {
  const pages: { docs: QueryDocumentSnapshot[]; stop: Unsubscribe; more: boolean }[] = [];
  let revision = 0;
  let wanted = 1;
  let closed = false;
  let failed = false;
  function trim(from: number) {
    pages.splice(from).forEach((p) => p.stop());
  }
  function emit(loading: boolean) {
    const rows = pages.flatMap((p) => p.docs.map((d) => ({ ...d.data(), id: d.id })));
    publish({ revision, rows, more: !!pages.at(-1)?.more, loading, error: failed });
  }
  function listen(index: number, after?: QueryDocumentSnapshot) {
    const page = { docs: [] as QueryDocumentSnapshot[], stop: () => {}, more: false };
    pages.push(page);
    page.stop = onSnapshot(
      query(source, ...(after ? [startAfter(after)] : []), limit(PAGE_SIZE + 1)),
      (snap) => {
        if (closed || pages[index] !== page) return;
        // Abrir outra página não altera os totais. Atualizar uma página já lida pode alterá-los.
        if (index === 0 || page.docs.length) revision++;
        const previous = page.docs.at(-1);
        page.docs = snap.docs.slice(0, PAGE_SIZE);
        page.more = snap.size > PAGE_SIZE;
        const tail = page.docs.at(-1);
        if (
          !page.more ||
          !previous ||
          !tail ||
          previous.id !== tail.id ||
          !(previous.get('fetchedAt') ?? previous.get('createdAt')).isEqual(
            tail.get('fetchedAt') ?? tail.get('createdAt'),
          )
        ) {
          trim(index + 1);
        }
        if (page.more && index + 1 < wanted && pages.length === index + 1) listen(index + 1, tail);
        else emit(false);
      },
      (error) => {
        if (closed || pages[index] !== page) return;
        console.error('[dashboard] Falha ao carregar avaliações', error);
        failed = true;
        wanted = index;
        trim(index);
        emit(false);
      },
    );
    emit(true);
  }
  listen(0);
  return {
    more() {
      const last = pages.at(-1);
      if (!closed && !failed && last?.more) {
        wanted = pages.length + 1;
        listen(pages.length, last.docs.at(-1));
      }
    },
    stop() {
      closed = true;
      trim(0);
    },
  };
}
