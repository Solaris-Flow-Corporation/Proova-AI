'use client';

import { createContext, useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useUser } from '@/firebase';
import { PLAN_PRICE } from '@/lib/pp-plans';

export const promotional = {starter:'R$ 19,99', monthly:'R$ 49,49', yearly:'R$ 494,99'};
export const selection = {starter:'starter', monthly:'gold', yearly:'enterprise'} as const;
type State = {enabled:boolean; available:boolean; count?:number; error?:boolean; badge?:string|null};
const off: State = {enabled:false, available:false};
export const Campaign = createContext<State>(off);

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

export function useCampaign(user?: User | null, poll = true) {
  const [state,setState] = useState<State | null>(null);
  const [version,refresh] = useState(0);
  const retry = useCallback(() => refresh(n => n+1), []);
  useEffect(() => {
    let live = true;
    let busy = false;
    async function read() {
      if (busy) return;
      busy = true;
      try {
        const token = user && !user.isAnonymous ? await user.getIdToken() : null;
        const response = await fetch('/api/founders', {cache:'no-store', 
          headers:token ? {Authorization:'Bearer ' + token} : {}});
        if (!response.ok) throw Error();
        const data = await response.json();
        if (live) setState(data);
      } catch { if (live) setState({...off, error:true}); }
      finally { busy = false; }
    }
    setState(null);
    void read();
    const timer = poll ? setInterval(() => { if (!document.hidden) void read(); }, 60000) : undefined;
    return () => { live = false; clearInterval(timer); };
  }, [user, poll, version]);
  return {state, retry};
}

export function FounderBanner({state}: {state:State}) {
  if (state.count === 100) return <p className="my-4 text-center text-sm">100 de 100 vagas de fundador preenchidas. Novas assinaturas seguem os preços regulares.</p>;
  if (!state.enabled || state.count == null) return null;
  return <div className="mx-auto my-5 max-w-xl rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4 text-center text-sm">
    <strong>{state.count} de 100 vagas preenchidas</strong>
    <div className="my-2 h-2 overflow-hidden rounded-full bg-orange-500/20" aria-hidden="true">
      <div className="h-full bg-orange-600" style={{width:state.count+'%'}} />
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
