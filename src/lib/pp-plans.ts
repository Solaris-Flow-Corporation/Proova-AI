/**
 * O que cada plano libera na página pública e no editor (uma única fonte da verdade).
 * Planos: Starter (barato, com limites, status 'starter'), e o plano completo Proova AI em dois ciclos:
 * mensal (status 'gold') e anual (status 'enterprise'). Os dois têm exatamente os mesmos recursos.
 * Níveis internos (não renomear: estão espelhados em businesses.ownerPlan e nas regras): 'premium' = Starter, 'pro' = completo.
 * O editor usa isto para bloquear; a página pública usa o plano ATUAL do dono para exibir,
 * então quem faz downgrade deixa de exibir os recursos bloqueados (sem apagar o que configurou).
 */

export type PPPlan = 'free' | 'premium' | 'pro';

export function ppPlanOf(membershipStatus?: string | null): PPPlan {
  // Piloto (demo de 5 min) sempre tem os benefícios do plano pago mais alto.
  if (membershipStatus === 'gold' || membershipStatus === 'enterprise' || membershipStatus === 'trial' || membershipStatus === 'pilot') return 'pro';
  if (membershipStatus === 'starter') return 'premium';
  return 'free';
}

export const PLAN_LABEL: Record<PPPlan, string> = { free: 'Sem plano ativo', premium: 'Starter', pro: 'Proova AI' };

export type PPCaps = {
  plan: PPPlan;
  selectionLimit: number;      // depoimentos exibidos
  layouts: string[];           // layouts de depoimentos
  secondaryColor: boolean;
  whatsappButton: boolean;
  externalSite: boolean;
  removeBranding: boolean;     // pode ocultar "Powered by Proova AI"
  customSlug: boolean;
  customSections: number;      // seções de texto livres
  blocks: { about: boolean; hours: boolean; socials: boolean; faq: boolean; map: boolean };
  faqLimit: number;
  reorder: boolean;
  ratingSummary: boolean;      // selo com a média Proova AI e a nota do Google
  maxBusinesses: number;       // empresas que a conta pode cadastrar
};

const ALL_LAYOUTS = ['grid', 'mural', 'carousel', 'popup'];

export function ppCaps(plan: PPPlan): PPCaps {
  if (plan === 'pro') {
    return {
      plan, selectionLimit: Infinity, layouts: ALL_LAYOUTS, secondaryColor: true, whatsappButton: true, externalSite: true,
      removeBranding: true, customSlug: true, customSections: 20,
      blocks: { about: true, hours: true, socials: true, faq: true, map: true }, faqLimit: 8, reorder: true, ratingSummary: true, maxBusinesses: 5,
    };
  }
  if (plan === 'premium') {
    // Starter: barato, para o teste inicial, com limites.
    return {
      plan, selectionLimit: 10, layouts: ['grid'], secondaryColor: false, whatsappButton: false, externalSite: false,
      removeBranding: false, customSlug: false, customSections: 0,
      blocks: { about: true, hours: true, socials: false, faq: false, map: false }, faqLimit: 0, reorder: false, ratingSummary: false, maxBusinesses: 1,
    };
  }
  return {
    plan, selectionLimit: 5, layouts: ['grid'], secondaryColor: false, whatsappButton: false, externalSite: false,
    removeBranding: false, customSlug: false, customSections: 0,
    blocks: { about: true, hours: true, socials: false, faq: false, map: false }, faqLimit: 0, reorder: false, ratingSummary: false, maxBusinesses: 1,
  };
}

/** Respostas geradas por IA por mês (custo de Gemini sob controle): curta sem plano ativo, generosa para quem paga. */
export const AI_MONTHLY_LIMIT: Record<PPPlan, number> = { free: 5, premium: 15, pro: 1000 };

/** Preços exibidos (mensal). Mantenha igual ao checkout. */
export const PLAN_PRICE = { starter: 'R$ 24,99', monthly: 'R$ 89,99', yearly: 'R$ 899,99' } as const;
