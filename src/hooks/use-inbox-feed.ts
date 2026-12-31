'use client';

import { useState, useMemo, useEffect } from 'react';
import { onSnapshot, type Firestore } from 'firebase/firestore';
import { inboxQueries, mergeInbox, type InboxRow } from '@/lib/inbox-feed';

export function useInboxFeed(
  db: Firestore,
  uid: string | undefined,
  business: string | null,
  history: boolean,
) {
  const [attempt, retry] = useState(0);
  const scope = useMemo(
    () => ({ attempt, uid, queries: uid && business ? inboxQueries(db, business, history, Date.now()) : [] }),
    [attempt, db, uid, business, history],
  );
  const [state, setState] = useState<{ scope: typeof scope; rows: InboxRow[]; error: boolean }>();
  useEffect(() => {
    let active = true;
    const groups = new Map<number, InboxRow[]>();
    const stops = scope.queries.map((source, index) =>
      onSnapshot(
        source,
        (snapshot) => {
          if (!active) return;
          groups.set(
            index,
            snapshot.docs.map((d) => ({ ...d.data(), id: d.id })),
          );
          if (groups.size === scope.queries.length)
            setState({ scope, rows: mergeInbox(scope.queries.map((_, i) => groups.get(i)!)), error: false });
        },
        () => {
          if (!active) return;
          active = false;
          setState({ scope, rows: [], error: true });
        },
      ),
    );
    return () => {
      active = false;
      stops.forEach((stop) => stop());
    };
  }, [scope]);
  return {
    data: state?.scope === scope ? state.rows : null,
    loading: state?.scope !== scope,
    error: state?.scope === scope && state.error,
    retry: () => retry((n) => n + 1),
  };
}
