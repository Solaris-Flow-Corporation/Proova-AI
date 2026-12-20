'use client';

import { createContext, useCallback, useEffect, useState } from 'react';
import { publicCampaign } from '@/app/actions/public-campaign';
import { readCampaign, readLandingCampaign, type CampaignState as State } from '@/lib/read-campaign';
import type { User } from 'firebase/auth';
import { useUser } from '@/firebase';
import { PLAN_PRICE } from '@/lib/pp-plans';

export const promotional = {starter:'R$ 19,99', monthly:'R$ 49,49', yearly:'R$ 494,99'};
export const selection = {starter:'starter', monthly:'gold', yearly:'enterprise'} as const;
const off: State = {enabled:false, available:false};
export const Campaign = createContext<State | null>(null);

export function rememberPlan(id: string, promo: boolean) {
  try {
    sessionStorage.setItem('proova-choice', JSON.stringify({plan:id, promo, time:Date.now()}));
  } catch {}
}
export function choice(): {plan:string; promo:boolean} | null {
  try {
    const value = JSON.parse(sessionStorage.getItem('proova-choice') || 'null');
    if (value && Date.now() - value.time < 1800000 && ['starter','gold','enterprise'].includes(value.plan)) return value;
  } catch {}
  return null;
}
export function chosenRoute(fallback: string) {
  const value = choice();
  return value ? '/pricing?plan=' + value.plan : fallback;
}

export function useCampaign(user?: User | null, poll = true, ready = true, catalogOnly = false) {
  const [state,setState] = useState<State | null>(null);
  const [version,refresh] = useState(0);
  const retry = useCallback(() => refresh(n => n+1), []);
  useEffect(() => {
    setState(null);
    if (!ready) return;
    const controller = new AbortController();
    const landing = poll && user === undefined && !catalogOnly;
    let busy = false;
    async function read() {
      if (busy) return;
      busy = true;
      try {
        const data = landing
          ? await readLandingCampaign(controller.signal, publicCampaign)
          : await readCampaign(user, catalogOnly, controller.signal);
        if (!controller.signal.aborted) setState(data);
      } catch {
        if (!controller.signal.aborted) setState({...off, error:true});
      } finally { busy = false; }
    }
    void read();
    const resume = () => { if (!document.hidden) void read(); };
    if (landing) {
      window.addEventListener('online', resume);
      document.addEventListener('visibilitychange', resume);
    }
    const timer = poll ? setInterval(resume, 60000) : undefined;
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [user, poll, version, ready, catalogOnly]);
  return {state, retry};
}

export function FounderBanner({state}: {state:State}) {
  if (state.count === 100) return <p className="my-4 text-center text-sm">100 de 100 vagas de fundador preenchidas. Novas assinaturas seguem os preços regulares.</p>;
  if (!state.enabled || state.count == null) return null;
  return <div className="mx-auto my-5 max-w-xl rounded-2xl border border-orange-500/40 bg-orange-500/10 [.proova-landing_&]:border-primary/40 [.proova-landing_&]:bg-primary/10 p-4 text-center text-sm">
    <strong>{state.count} de 100 vagas preenchidas</strong>
    <div className="my-2 h-2 overflow-hidden rounded-full bg-orange-500/20 [.proova-landing_&]:bg-primary/20" aria-hidden="true">
      <div className="h-full bg-orange-600 [.proova-landing_&]:bg-primary" style={{width:state.count+'%'}} />
    </div>
    {state.available ? 'Até 45% de desconto. O preço de fundador vale enquanto a mesma assinatura permanecer ativa.' :
      'As vagas restantes estão em checkout. Tente novamente em alguns minutos.'}
  </div>;
}

export function FounderBadge() {
  const {user} = useUser();
  const {state} = useCampaign(user, false);
  return state?.badge ? <span className="inline-flex rounded-full bg-orange-500/15 px-3 py-1 text-xs font-bold text-orange-800 dark:text-orange-300">★ Fundador Proova AI</span> : null;
}

export function OfferPrice({plan}: {plan:string}) {
  const id = plan as keyof typeof PLAN_PRICE;
  return <span className="block text-sm font-medium"><s>{PLAN_PRICE[id]}</s> · {id === 'starter' ? '20%' : '45%'} de desconto</span>;
}
