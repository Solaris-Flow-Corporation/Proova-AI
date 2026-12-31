'use client';

import { useCallback, useEffect, useState } from 'react';
import { updateDoc, type DocumentReference } from 'firebase/firestore';

/**
 * Controla um tour de página que aparece uma vez por usuário.
 * `field` é a flag gravada em users/{uid} ao concluir (ex.: 'metricsTourDone').
 * `?tour=1` na URL reabre; `start()` reabre pelo botão de ajuda.
 */
export function usePageTour(userDocRef: DocumentReference | null, userData: any, field: string, { autoStart = true }: { autoStart?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const loaded = !!userData;
  const done = !!userData?.[field];

  useEffect(() => {
    if (!loaded) return;
    let forced = false;
    try { forced = new URLSearchParams(window.location.search).get('tour') === '1'; } catch {}
    if (forced || (autoStart && !done)) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, autoStart]);

  const start = useCallback(() => setOpen(true), []);
  const finish = useCallback(() => {
    setOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.get('tour') === '1') {
      url.searchParams.delete('tour');
      window.history.replaceState(window.history.state, '', url);
    }
    if (userDocRef && !done) updateDoc(userDocRef, { [field]: true }).catch(() => {});
  }, [userDocRef, field, done]);

  return { open, start, finish };
}
