import type { Plan } from './cakto';

export const founderCents = { starter: 1999, gold: 4949, enterprise: 49499 };

function cents(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const raw = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const n = Math.round(Number(raw) * 100);
  return Number.isSafeInteger(n) ? n : null;
}

// amount é o total cobrado. fees inclui custos do vendedor e não deve ser abatido.
// Aceita o preço anunciado ou esse preço acrescido da taxa explícita do comprador.
export function priceAlert(data: Record<string, any>, plan: Plan, expected = founderCents[plan]) {
  const total = cents(data.smart_installment?.plan_amount ?? data.amount);
  const fee = cents(data.charged_fees) ?? 0;
  const interest = (cents(data.interest) ?? 0) + (cents(data.additionalInstallmentInterest) ?? 0);
  const currency = data.currency || 'BRL';
  if (
    currency === 'BRL' &&
    total !== null &&
    (total === expected ||
      total - interest === expected ||
      (fee === 99 && total - interest - fee === expected))
  )
    return null;
  return {
    type: total === null ? 'missing_amount' : 'founder_price_mismatch',
    plan,
    currency,
    expectedCents: expected,
    chargedCents: total,
    buyerFeeCents: fee,
    interestCents: interest,
  };
}
