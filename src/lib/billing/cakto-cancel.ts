import { resolvePlan } from './cakto';

export interface SwitchJob {
  uid: string;
  previous: string;
  previousPlan: string;
  subscription: string;
  plan: string;
  order: string;
  previousEmails: string[];
  email: string;
}

const idOf = (value: any): string => (typeof value === 'string' ? value : (value?.id ?? ''));
const valid = (id: string) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const ended = (status: string) => ['canceled', 'expired'].includes(status);
function matches(order: any, id: string, subscription: string, plan: string, emails: string[]) {
  const email = String(order.customer?.email || '')
    .trim()
    .toLowerCase();
  return (
    order.id === id &&
    idOf(order.subscription) === subscription &&
    !!email &&
    emails.includes(email) &&
    resolvePlan({
      ...order,
      offer: { id: idOf(order.offer) },
      product: typeof order.product === 'string' ? { id: order.product } : order.product,
    }) === plan
  );
}

// reserve() fences the irreversible request in Firestore. Later workers only reconcile.
export async function cancelPrevious(
  job: SwitchJob,
  sent: boolean,
  reserve: () => Promise<boolean>,
  http = fetch,
  env: Record<string, string | undefined> = process.env,
) {
  const { previous, subscription, order } = job;
  if (
    ![previous, subscription, order].every(valid) ||
    previous === subscription ||
    job.previousPlan === job.plan
  )
    return 'invalid_switch';
  const { CAKTO_CLIENT_ID: client_id, CAKTO_CLIENT_SECRET: client_secret } = env;
  if (!client_id || !client_secret) return 'missing_credentials';
  const root = 'https://api.cakto.com.br/public_api/';
  const request = async (path: string, init: RequestInit) => {
    const res = await http(root + path, {
      ...init,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error('cakto_http_' + res.status);
    return res;
  };
  const token = await (
    await request('token/', { method: 'POST', body: new URLSearchParams({ client_id, client_secret }) })
  ).json();
  if (!token.access_token) return 'missing_token';
  const headers = { Authorization: 'Bearer ' + token.access_token };
  const get = async (path: string) => (await request(path, { headers })).json();
  const oldPath = 'subscriptions/' + previous + '/';
  const old = await get(oldPath);
  if (old.id !== previous) return 'previous_mismatch';
  if (ended(old.status)) return 'done';
  if (sent) return 'unconfirmed';
  if (old.status !== 'active' || !valid(idOf(old.parent_order))) return 'check_previous';
  const [next, purchase, original] = await Promise.all([
    get('subscriptions/' + subscription + '/'),
    get('orders/' + order + '/'),
    get('orders/' + idOf(old.parent_order) + '/'),
  ]);
  if (
    next.id !== subscription ||
    idOf(next.parent_order) !== order ||
    !(Date.parse(old.createdAt) < Date.parse(next.createdAt))
  )
    return 'invalid_sequence';
  if (
    !matches(original, idOf(old.parent_order), previous, job.previousPlan, job.previousEmails) ||
    !matches(purchase, order, subscription, job.plan, [job.email])
  )
    return 'ownership_or_plan';
  if (purchase.status !== 'paid' || next.status !== 'active') return 'not_confirmed';
  if (!(await reserve())) return 'stale';
  try {
    await request(oldPath + 'cancel/', { method: 'POST', headers });
  } catch {
    // A timeout or "already canceled" response does not establish the final state.
  }
  const check = await get(oldPath);
  return check.id === previous && ended(check.status) ? 'done' : 'unconfirmed';
}
