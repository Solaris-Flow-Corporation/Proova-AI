// Datas sem horário representam o dia de cobrança no Brasil.
export function paymentDate(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  if (!/^\d{4}-\d{2}-\d{2}(?:T| |$)/.test(value)) return null;
  const calendar = new Date(value.slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== value.slice(0, 10))
    return null;
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00-03:00' : value);
  return Number.isFinite(ms) ? ms : null;
}

type DateField = { toMillis?: () => number };
export function renewalDate(
  u:
    | {
        membershipStatus?: string;
        planRenewsAt?: DateField;
        planUpdatedAt?: DateField;
        planActivatedAt?: DateField;
        planPaidAt?: DateField;
      }
    | null
    | undefined,
) {
  const exact = u?.planRenewsAt?.toMillis?.();
  if (exact) return { ms: exact, estimated: false };
  const last =
    u?.planPaidAt?.toMillis?.() || u?.planUpdatedAt?.toMillis?.() || u?.planActivatedAt?.toMillis?.();
  if (!last || !['starter', 'gold', 'enterprise', 'pro'].includes(u?.membershipStatus || '')) return null;
  // Calendário de Brasília, limitado ao último dia do mês (31/jan e 29/fev).
  const local = new Date(last - 3 * 3600000);
  const day = local.getUTCDate();
  const months = u?.membershipStatus === 'enterprise' || u?.membershipStatus === 'pro' ? 12 : 1;
  local.setUTCMonth(local.getUTCMonth() + months + 1, 0);
  local.setUTCDate(Math.min(day, local.getUTCDate()));
  return { ms: local.getTime() + 3 * 3600000, estimated: true };
}

export function daysUntilRenewal(ms: number, now = Date.now()) {
  const day = (value: number) => Math.floor((value - 3 * 3600000) / 86400000);
  return day(ms) - day(now);
}
