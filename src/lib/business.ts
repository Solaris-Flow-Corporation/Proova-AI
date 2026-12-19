/**
 * Empresa (clínica, consultório, agência...): quem aparece nas páginas públicas, nos depoimentos e no Inbox.
 * A conta (users/{uid}) é a pessoa e a cobrança; uma conta pode ter várias empresas, conforme o plano.
 *
 *   businesses/{businessId}                 perfil público da empresa + contadores
 *     /pp/{docId}  /testimonials  /widgets  /private_feedbacks  /googleReviews  /members
 *   slugs/{slug}  ->  { userId: dono, businessId, type }
 *
 * Só o servidor cria empresas (/api/business), porque é ele que confere o limite do plano.
 */
import { ppCaps, ppPlanOf } from '@/lib/pp-plans';

/** Categorias simples: cada uma vale para o ramo inteiro (Clínica = qualquer clínica; Hotel e pousada = hospedagem). */
export const BUSINESS_TYPES: { value: string; label: string; emoji: string }[] = [
  { value: 'clinica', label: 'Clínica (qualquer especialidade)', emoji: '🏥' },
  { value: 'hotel', label: 'Hotel e pousada', emoji: '🏨' },
  { value: 'restaurante', label: 'Restaurante', emoji: '🍽️' },
  { value: 'salao', label: 'Salão e barbearia', emoji: '💇' },
];

export type Business = {
  id: string;
  ownerUid: string;
  // Os campos mantêm os nomes que já existiam no perfil do usuário (companyName, companySlug...).
  companyName: string;
  companySlug: string;
  businessType: string;
  contactWhatsapp?: string;
  city?: string;
  state?: string;
  googlePlaceId?: string;
  googleMapsUrl?: string;
  googleConnected?: boolean;
  logoUrl?: string;
  testimonialsCount?: number;
  collectionViewCount?: number;
  ppVisitCount?: number;
  googleRedirectCount?: number;
  whatsappClickCount?: number;
  inboxNewCount?: number;
  /** Estrelas de feedbacks do Inbox já apagados pela retenção (24 meses): { '1': n, ... }. Só alimenta a nota média. */
  purgedRatings?: Record<string, number>;
  initialSetupPending?: boolean;
  onboardingDone?: boolean;
  isSetupProcessDone?: boolean;
  firstLinkSharedAt?: unknown;
  firstApprovedAt?: unknown;
  lastReviewSyncAt?: unknown;
  createdAt?: unknown;
  [key: string]: unknown;
};

/** Quantas empresas o plano permite (membershipStatus da conta). */
export function maxBusinessesFor(membershipStatus?: string | null): number {
  return ppCaps(ppPlanOf(membershipStatus)).maxBusinesses;
}

export type BusinessInput = { companyName: string; companySlug: string; businessType: string; city?: string; state?: string; contactWhatsapp?: string };

export type CreateBusinessError = 'unauthorized' | 'bad_request' | 'invalid_slug' | 'slug_taken' | 'limit' | 'server_error';

/** Cria uma empresa pela API. Devolve o id, ou o código do erro. */
export async function createBusiness(idToken: string, input: BusinessInput): Promise<{ id: string } | { error: CreateBusinessError; message?: string; max?: number }> {
  try {
    const r = await fetch('/api/business', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(input),
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data?.id) return { id: data.id };
    return { error: (data?.error as CreateBusinessError) || 'server_error', message: data?.message, max: data?.max };
  } catch {
    return { error: 'server_error' };
  }
}

/** Vocabulário por categoria, para o painel falar a língua do negócio (cliente, paciente, hóspede...). */
export type Vocab = {
  cliente: string; clientes: string; empresa: string; atendimento: string;
  /** "a clínica" / "o restaurante" */ aEmpresa: string;
  /** "da clínica" / "do restaurante" */ daEmpresa: string;
  /** "na clínica" / "no restaurante" */ naEmpresa: string;
  /** "sua clínica" / "seu restaurante" */ suaEmpresa: string;
  /** "nossa clínica" / "nosso restaurante" */ nossaEmpresa: string;
};
function mk(cliente: string, clientes: string, empresa: string, atendimento: string, fem: boolean): Vocab {
  return {
    cliente, clientes, empresa, atendimento,
    aEmpresa: `${fem ? 'a' : 'o'} ${empresa}`, daEmpresa: `${fem ? 'da' : 'do'} ${empresa}`, naEmpresa: `${fem ? 'na' : 'no'} ${empresa}`,
    suaEmpresa: `${fem ? 'sua' : 'seu'} ${empresa}`, nossaEmpresa: `${fem ? 'nossa' : 'nosso'} ${empresa}`,
  };
}
const VOCABS: Record<string, Vocab> = {
  clinica: mk('paciente', 'pacientes', 'clínica', 'consulta', true),
  hotel: mk('hóspede', 'hóspedes', 'hospedagem', 'estadia', true),
  restaurante: mk('cliente', 'clientes', 'restaurante', 'visita', false),
  salao: mk('cliente', 'clientes', 'salão', 'atendimento', false),
};
const DEFAULT_VOCAB: Vocab = mk('cliente', 'clientes', 'empresa', 'atendimento', true);
export function vocabFor(type?: string | null): Vocab { return (type && VOCABS[type]) || DEFAULT_VOCAB; }
export function capFirst(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }
