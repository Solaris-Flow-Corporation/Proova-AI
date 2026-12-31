'use client';

import { useEffect, useState } from 'react';

/** Nota do Google da empresa (cache de 6h no servidor). null enquanto carrega ou se não houver. */
export function useGoogleRating(businessId?: string | null) {
  const [value, setValue] = useState<{ businessId: string; rating: number; count: number } | null>(null);
  useEffect(() => {
    setValue(null);
    if (!businessId) return;
    let cancelled = false;
    fetch(`/api/google-rating?businessId=${encodeURIComponent(businessId)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.rating > 0 && d?.count > 0) setValue({ businessId, rating: d.rating, count: d.count }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [businessId]);
  return value && value.businessId === businessId ? value : null;
}
