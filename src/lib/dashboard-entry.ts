type Account = { membershipStatus?: string; isAdmin?: boolean; planActivatedAt?: unknown };

export function hasSubscription(status?: string) {
  return status === 'starter' || status === 'gold' || status === 'enterprise';
}

export function firstSubscription(account?: Account | null) {
  return !account || (!account.isAdmin && !account.planActivatedAt &&
    !hasSubscription(account.membershipStatus) && account.membershipStatus !== 'expired');
}

export const plansBack = '/dash?origem=planos';
export const paymentReturn = '/dash?pago=1';

export function dashboardEntry(search: string) {
  const query = new URLSearchParams(search);
  if (query.get('origem') === 'planos') return 'plans';
  if (query.get('pago') === '1') return 'payment';
  if (query.get('tour') === '1') return 'replay';
  return 'normal';
}

export function showWelcome(entry: ReturnType<typeof dashboardEntry>, status: string | undefined, done?: boolean) {
  if (!hasSubscription(status)) return false;
  return (entry === 'payment' && done === false) || (entry === 'replay' && done === true);
}
