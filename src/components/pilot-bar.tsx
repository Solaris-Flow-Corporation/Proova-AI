'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { doc } from 'firebase/firestore';
import { Timer } from 'lucide-react';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { cn } from '@/lib/utils';

/** Contador do piloto de 5 minutos: fica visível em todas as telas enquanto a conta anônima estiver em teste. */
export function PilotBar() {
  const pathname = usePathname() || '';
  const { user } = useUser();
  const db = useFirestore();
  const ref = useMemo(() => (db && user?.isAnonymous ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data } = useDoc(ref);
  const u = data as any;
  const endsAt: number | null = u?.membershipStatus === 'pilot' ? u?.pilotEndsAt?.toMillis?.() ?? null : null;

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);

  if (!endsAt || now >= endsAt || pathname.startsWith('/pricing')) return null;
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const urgent = left <= 60;

  return (
    <div role="status" aria-live="off"
      className={cn('fixed bottom-[104px] left-1/2 -translate-x-1/2 z-[130] flex items-center gap-2 rounded-full border px-4 py-2 shadow-xl backdrop-blur-md text-[11px] font-black uppercase tracking-widest',
        urgent ? 'bg-destructive text-white border-destructive' : 'bg-foreground text-background border-foreground/10')}>
      <Timer className="w-4 h-4" />
      <span>Piloto</span>
      <span className="tabular-nums text-sm">{mm}:{ss}</span>
    </div>
  );
}
