'use client';

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { RefreshCw } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

const endpoint = '/api/reviews/refresh';

function localTime(ms: number) {
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function ReviewRefresh({ user, businessId, lastSync }: { user: User; businessId: string; lastSync: number }) {
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [serverNextAt, setServerNextAt] = useState(0);
  const [lastAt, setLastAt] = useState(lastSync);
  const [nextAt, setNextAt] = useState(0);

  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    async function check() {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`${endpoint}?businessId=${encodeURIComponent(businessId)}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (controller.signal.aborted) return;
        setServerNextAt(data.nextAt || 0);
        setLastAt(data.lastAt || 0);
        setNextAt(data.nextAt > data.now ? Date.now() + data.nextAt - data.now : 0);
      } catch { /* O POST sempre confere o limite no servidor. */ }
      finally { if (!controller.signal.aborted) setChecking(false); }
    }
    void check();
    window.addEventListener('focus', check);
    return () => {
      controller.abort();
      window.removeEventListener('focus', check);
    };
  }, [businessId, user, busy, lastSync]);

  useEffect(() => {
    if (!nextAt) return;
    const timer = window.setTimeout(() => setNextAt(0), Math.max(0, nextAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextAt]);

  async function refresh() {
    if (checking || busy || nextAt) return;
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ businessId }),
      });
      const data = await res.json();
      if (data.nextAt) setServerNextAt(data.nextAt);
      if (data.lastAt) setLastAt(data.lastAt);
      if (data.nextAt > data.now) setNextAt(Date.now() + data.nextAt - data.now);
      if (res.ok) {
        toast({ title: 'Buscando avaliações…', description: 'As novas avaliações aparecerão aqui quando a busca terminar.' });
      } else if (res.status === 429) {
        toast({ title: 'Aguarde o intervalo de 5 horas', description: 'Confira no painel quando poderá atualizar novamente.' });
      } else if (data.error === 'no_place') {
        toast({ title: 'Vincule pela busca do Google', description: 'Selecione a empresa em Configurações > Google. Apenas o link manual não permite buscar avaliações.' });
      } else if (res.status === 403) {
        toast({ title: 'Recurso do plano completo', description: 'Disponível nos planos Proova AI mensal e anual.' });
      } else throw new Error('refresh');
    } catch {
      toast({ title: 'Não foi possível confirmar a busca', description: 'Verifique sua conexão e tente novamente.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-tour="review-refresh" className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" onClick={refresh} disabled={checking || busy || !!nextAt}
        aria-describedby="review-refresh-info"
        className="flex min-h-9 items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-primary enabled:hover:underline disabled:opacity-60">
        <RefreshCw aria-hidden="true" className={`size-3 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Atualizando…' : 'Atualizar agora'}
      </button>
      <p id="review-refresh-info" role="status" className="text-xs text-muted-foreground">
        O botão fica disponível 5 horas após a última busca manual ou automática da empresa.
        {!!lastAt && <span className="block">Última busca em {localTime(lastAt)}.</span>}
        {!!nextAt && <span className="block font-semibold">Próxima atualização manual em {localTime(serverNextAt)}.</span>}
      </p>
    </div>
  );
}
