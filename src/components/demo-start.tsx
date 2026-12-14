'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/firebase';
import { startPilot } from '@/lib/pilot';
import { BUSINESS_TYPES } from '@/lib/business';
import { toast } from '@/hooks/use-toast';

/** Botão "Fazer uma demo": o visitante escolhe o tipo de negócio e entra numa demo de 5 minutos já personalizada. */
export function DemoStart({ className, label = 'Fazer uma demo grátis de 5 min' }: { className?: string; label?: string }) {
  const auth = useAuth();
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [loading, setLoading] = useState(false);

  const start = async (businessType: string) => {
    if (!auth || loading) return;
    setLoading(true);
    try {
      await startPilot(auth, businessType);
      router.push('/dash');
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Demo indisponível', description: e?.message || 'Tente novamente.' });
      setLoading(false);
    }
  };

  if (!picking) {
    return (
      <Button type="button" variant="outline" onClick={() => setPicking(true)} className={className}>
        <Timer className="w-4 h-4" /> {label}
      </Button>
    );
  }
  return (
    <div className="w-full max-w-md mx-auto space-y-2">
      <p className="text-xs font-bold text-muted-foreground">Qual é o seu tipo de negócio? A demo vai usar a sua realidade.</p>
      <div className="grid grid-cols-2 gap-2">
        {BUSINESS_TYPES.map((b) => (
          <button key={b.value} type="button" onClick={() => start(b.value)} disabled={loading}
            className="flex items-center gap-2 rounded-xl border bg-background px-3 py-3 text-left text-xs font-bold hover:border-primary hover:text-primary transition-colors disabled:opacity-50">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : <span className="text-base shrink-0">{b.emoji}</span>}
            <span className="leading-tight">{b.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
