/**
 * Normaliza um WhatsApp brasileiro para só dígitos com DDI (55).
 * Aceita "(83) 9 9999-9999", "83999999999", "+55 83 99999-9999". Retorna null se não parecer um número válido.
 */
export function normalizeBrWhatsapp(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let d = input.replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (!/^55\d{10,11}$/.test(d)) return null;
  return d;
}

export function whatsappLink(number: string, message?: string) {
  const base = `https://wa.me/${number.replace(/\D/g, '')}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export const WHATSAPP_EXAMPLE = '(83) 9 9999-9999';

/** Formata números salvos sem confundir o DDD 55 com o DDI do Brasil. */
export function formatBrWhatsapp(number: string) {
  const normalized = normalizeBrWhatsapp(number);
  return normalized ? maskBrPhone(normalized) : number;
}

/** Máscara progressiva para celulares e telefones fixos com DDD. */
export function maskBrPhone(value: string) {
  let d = value.replace(/\D/g, '').replace(/^0+/, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return '(' + d;
  const local = d.slice(2);
  const mobile = local.startsWith('9') || local.length === 9;
  const prefix = mobile ? local[0] : '';
  const rest = local.slice(prefix.length);
  const line = rest.length > 4 ? rest.slice(0, 4) + '-' + rest.slice(4) : rest;
  return '(' + d.slice(0, 2) + ') ' + [prefix, line].filter(Boolean).join(' ');
}
