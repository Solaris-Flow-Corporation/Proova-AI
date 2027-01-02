'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Firestore, Query } from 'firebase/firestore';
import {
  dashboardQueries,
  dashboardCounts,
  emptyFeed,
  watchPages,
  type Period,
  type FeedState,
} from '@/lib/dashboard-feed';

export function usePages(query: Query | null) {
  const [state, setState] = useState<{ query: Query; feed: FeedState }>();
  const controller = useRef<ReturnType<typeof watchPages> | null>(null);
  useEffect(() => {
    if (!query) return;
    const live = watchPages(query, (feed) => setState({ query, feed }));
    controller.current = live;
    return () => {
      live.stop();
      controller.current = null;
    };
  }, [query]);
  const feed = state?.query === query ? state.feed : emptyFeed;
  return {
    ...feed,
    loading: !!query && (state?.query !== query || feed.loading),
    loadMore: () => controller.current?.more(),
  };
}

export function useDashboardFeed(
  db: Firestore,
  id: string | null,
  place: string | undefined,
  period: Period,
) {
  const [revision, reload] = useState(0);
  const queries = useMemo(
    // Cada tentativa cria novas consultas, mesmo com os mesmos filtros.
    () => (id ? { ...dashboardQueries(db, id, place, period, Date.now()), revision } : null),
    [db, id, place, period, revision],
  );
  const proova = usePages(queries?.proova ?? null);
  const google = usePages(queries?.awaiting ?? null);
  const [result, setResult] = useState<{
    queries: typeof queries;
    counts: Awaited<ReturnType<typeof dashboardCounts>>;
  }>();
  useEffect(() => {
    if (!queries) return;
    let active = true;
    const timer = setTimeout(() => {
      dashboardCounts(queries).then((counts) => {
        if (active) setResult({ queries, counts });
      });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [queries, google.revision, proova.revision]);
  const counts = result?.queries === queries ? result.counts : null;
  return { proova, google, counts, retry: () => reload((r) => r + 1) };
}
