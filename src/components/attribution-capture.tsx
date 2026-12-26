'use client';
import { MARKETING_PATHS } from '@/lib/attribution';

import { Suspense, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { browserHandoff, getAttribution } from '@/lib/attribution';

function Capture() {
  const path = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    const origin = getAttribution();
    if (!origin || origin.source === 'direto' || !MARKETING_PATHS.includes(path)) return;
    if (!/Instagram|FBAN|FBAV|TikTok|BytedanceWebview/i.test(navigator.userAgent)) return;
    const current = new URL(window.location.href);
    if (current.searchParams.has('utm_source')) return;
    new URL(browserHandoff()).searchParams.forEach((value, key) => {
      if (key.startsWith('utm_')) current.searchParams.set(key, value);
    });
    if (current.href !== window.location.href) window.history.replaceState(null, '', current.href);
  }, [path, params]);
  return null;
}

export function AttributionCapture() {
  return <Suspense fallback={null}><Capture /></Suspense>;
}
