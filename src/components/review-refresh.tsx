'use client';

import { useEffect, useRef, useState } from 'react';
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
  const dialog = useRef<HTMLDialogElement>(null);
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
    <div data-tour="review-refresh">
      <button type="button" onClick={() => dialog.current?.showModal()} disabled={checking || busy}
        aria-haspopup="dialog"
        className="flex min-h-10 items-center gap-2 rounded-xl bg-primary/10 px-3 text-xs font-bold text-primary enabled:hover:bg-primary/20 disabled:opacity-60">
        <RefreshCw aria-hidden="true" className={`size-4 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Atualizando…' : 'Atualizar agora'}
      </button>
      <dialog ref={dialog} aria-labelledby="refresh-title" aria-describedby="refresh-info"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/60">
        <h3 id="refresh-title" className="text-lg font-bold">
          {nextAt ? 'Aguarde para atualizar' : 'Buscar avaliações no Google?'}
        </h3>
        <p id="refresh-info" className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Você pode atualizar a cada 5 horas, contando da última busca manual ou automática da empresa.
          O intervalo vale mesmo se não houver avaliações novas.
        </p>
        {!!lastAt && <p className="mt-3 text-sm">Última busca em {localTime(lastAt)}.</p>}
        <p role="status" className="text-sm font-semibold">
          {!!nextAt && <>Próxima atualização manual em {localTime(serverNextAt)}.</>}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="min-h-11 rounded-xl border px-4 text-sm font-semibold"
            onClick={() => dialog.current?.close()}>
            {nextAt ? 'Fechar' : 'Cancelar'}
          </button>
          {!nextAt && (
            <button type="button" className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
              disabled={checking || busy} onClick={() => { dialog.current?.close(); void refresh(); }}>
              Confirmar busca
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}
