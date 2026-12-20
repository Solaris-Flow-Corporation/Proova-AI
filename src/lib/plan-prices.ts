import type { CampaignState } from './read-campaign';
import { PLAN_PRICE } from './pp-plans';

const founderPrices = { starter: 'R$ 19,99', monthly: 'R$ 49,49', yearly: 'R$ 494,99' };
export const selection = { starter: 'starter', monthly: 'gold', yearly: 'enterprise' } as const;

export type PlanPrice = {
  price: string;
  original: string | null;
  discount: number;
};

// O catálogo público só mostra descontos disponíveis para novas assinaturas.
// Em /pricing, um fundador mantém o preço do seu plano mesmo após o lançamento.
export function planPrices(state: CampaignState | null) {
  if (!state || state.error) return null;
  const promo = state.enabled && state.available;
  const badge = state.badge;
  function offer(key: keyof typeof PLAN_PRICE): PlanPrice {
    const regular = PLAN_PRICE[key];
    if (!promo && badge !== selection[key]) return { price: regular, original: null, discount: 0 };
    return { price: founderPrices[key], original: regular, discount: key === 'starter' ? 20 : 45 };
  }
  return { promo, starter: offer('starter'), monthly: offer('monthly'), yearly: offer('yearly') };
}
