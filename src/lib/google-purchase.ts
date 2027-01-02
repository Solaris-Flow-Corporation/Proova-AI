import { createHash } from 'node:crypto';
import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { validClick, type Click } from './google-click';

const jobs = 'google_ads_purchases';
type Sale = {
  uid: string;
  order: string;
  amount: unknown;
  recurrence: unknown;
  paidAt: number | null;
  event: string;
  existing: boolean;
};
type Job = { uid: string; value: number; paidAt: number; mode: string; attempts: number };

function mode() {
  if (process.env.GOOGLE_ADS_MODE === 'validate') return 'validate';
  if (
    process.env.GOOGLE_ADS_MODE === 'live' &&
    process.env.VERCEL_ENV === 'production' &&
    !process.env.FIRESTORE_EMULATOR_HOST
  )
    return 'live';
}

// O pedido é reservado na mesma transação da primeira ativação. Nenhuma chamada externa aqui.
export function queueGoogle(tx: Transaction, db: Firestore, sale: Sale) {
  const run = mode();
  const value = Number(sale.amount);
  if (
    !run ||
    sale.existing ||
    sale.event !== 'purchase_approved' ||
    !sale.order ||
    (sale.recurrence != null && Number(sale.recurrence) !== 1) ||
    !Number.isFinite(value) ||
    value <= 0
  )
    return;
  const id = createHash('sha256')
    .update('cakto:' + sale.order)
    .digest('hex');
  tx.set(db.collection(jobs).doc(id), {
    uid: sale.uid,
    value,
    paidAt: sale.paidAt ?? Date.now(),
    mode: run,
    attempts: 0,
    dueAt: Timestamp.now(),
  });
  return id;
}

export function googlePayload(job: Job, id: string, click: Click) {
  const accountId = process.env.GOOGLE_ADS_CUSTOMER_ID?.replace(/-/g, '') || '';
  const manager = process.env.GOOGLE_ADS_MANAGER_ID?.replace(/-/g, '');
  const action = process.env.GOOGLE_ADS_PURCHASE_ACTION_ID || '';
  if (!/^\d{10}$/.test(accountId) || !/^\d+$/.test(action) || (manager && !/^\d{10}$/.test(manager)))
    throw Error('config');
  return {
    validateOnly: job.mode !== 'live',
    destinations: [
      {
        operatingAccount: { accountType: 'GOOGLE_ADS', accountId },
        ...(manager ? { loginAccount: { accountType: 'GOOGLE_ADS', accountId: manager } } : {}),
        productDestinationId: action,
      },
    ],
    consent: { adUserData: 'CONSENT_GRANTED', adPersonalization: 'CONSENT_DENIED' },
    events: [
      {
        eventSource: 'WEB',
        eventTimestamp: new Date(job.paidAt).toISOString(),
        transactionId: id,
        currency: 'BRL',
        conversionValue: job.value,
        adIdentifiers: { [click.kind]: click.value },
      },
    ],
  };
}

async function token() {
  const {
    GOOGLE_ADS_CLIENT_ID: client_id,
    GOOGLE_ADS_CLIENT_SECRET: client_secret,
    GOOGLE_ADS_REFRESH_TOKEN: refresh_token,
  } = process.env;
  if (!client_id || !client_secret || !refresh_token) throw Error('config');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(4500),
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id, client_secret, refresh_token }),
  });
  const access = res.ok && (await res.json()).access_token;
  if (!access) throw Error('oauth');
  return access;
}

async function ingest(payload: ReturnType<typeof googlePayload>) {
  const access = await token();
  const res = await fetch('https://datamanager.googleapis.com/v1/events:ingest', {
    method: 'POST',
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw Error('http_' + res.status);
  const data = await res.json();
  if (!data.requestId) throw Error('response');
  return { requestId: String(data.requestId), warnings: data.fieldWarnings?.length || 0 };
}

export async function runGoogle(db: Firestore, id: string) {
  const ref = db.collection(jobs).doc(id);
  const job = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const due = snap.get('dueAt')?.toMillis();
    if (!due || due > Date.now()) return;
    const item = snap.data() as Job;
    tx.update(ref, { dueAt: Timestamp.fromMillis(Date.now() + 120000), attempts: item.attempts + 1 });
    return item;
  });
  if (!job) return;
  const finish = (state: string, extra: Record<string, unknown> = {}) =>
    ref.set({ state, at: Timestamp.now(), ...extra });
  if (job.mode !== mode()) return finish('disabled');
  try {
    const consent = (await db.collection('google_ads_consents').doc(job.uid).get()).data();
    const click = validClick(consent?.click);
    if (
      !consent ||
      !click ||
      consent.at > job.paidAt + 1000 ||
      click.at > job.paidAt + 1000 ||
      consent.expiresAt.toMillis() <= Date.now() ||
      job.paidAt > Date.now() + 1000
    )
      return finish('skipped');
    const receipt = await ingest(googlePayload(job, id, click));
    await finish(job.mode === 'validate' ? 'validated' : 'submitted', receipt);
    console.info('[google-ads]', job.mode, receipt.requestId, receipt.warnings);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    const reason = /^(oauth|config|response|http_\d{3})$/.test(message) ? message : 'transport';
    console.warn('[google-ads]', reason);
    if (job.attempts >= 5) return finish('failed', { reason });
    await ref.update({ reason, dueAt: Timestamp.fromMillis(Date.now() + 300000 * 2 ** job.attempts) });
  }
}

export async function retryGoogle(db: Firestore) {
  const batch = await db.collection(jobs).where('dueAt', '<=', Timestamp.now()).limit(5).get();
  await Promise.all(batch.docs.map((doc) => runGoogle(db, doc.id)));
  const expired = await db
    .collection('google_ads_consents')
    .where('expiresAt', '<=', Timestamp.now())
    .limit(100)
    .get();
  if (expired.size) {
    const cleanup = db.batch();
    expired.docs.forEach((doc) => cleanup.delete(doc.ref, { lastUpdateTime: doc.updateTime }));
    await cleanup.commit();
  }
  return batch.size;
}

// Somente um evento fictício. Ignora o modo ativo e nunca lê pedidos nem grava no Firestore.
export async function validateGoogle() {
  const now = Date.now();
  const payload = googlePayload(
    { mode: 'validate', value: 1, paidAt: now, uid: '', attempts: 0 },
    'proova-validation-' + now,
    { kind: 'gclid', value: 'ProovaValidationOnly', at: now - 60000 },
  );
  return ingest({ ...payload, validateOnly: true });
}
