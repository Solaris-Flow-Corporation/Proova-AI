import { createHash } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

export async function metaPurchase(db: Firestore, uid: string, email: string | undefined,
  event: string, data: {id?: string; refId?: string; amount?: number | string; recurrence?: number}) {
  const id = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  const test = process.env.META_TEST_EVENT_CODE?.trim();
  const order = data.id || data.refId;
  const value = Number(data.amount);
  if (!id || !/^\d+$/.test(id) || !token || !order || event !== 'purchase_approved'
    || Number(data.recurrence) > 1 || !Number.isFinite(value) || value <= 0) return;

  const consent = (await db.collection('meta_consents').doc(uid).get()).data();
  const now = Date.now();
  if (!consent || !(consent.at >= now - 86400000 && consent.at <= now)) return;

  const event_id = hash('cakto:' + order);
  const receipt = db.collection('meta_purchases').doc(event_id);
  try {
    await receipt.create({ at: now });
  } catch (err) {
    if ((err as {code?: number}).code === 6) return;
    throw err;
  }
  try {
    const result = await fetch('https://graph.facebook.com/v24.0/' + id + '/events', {
      method: 'POST', signal: AbortSignal.timeout(5000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        test_event_code: test || undefined,
        data: [{
          event_name: 'Purchase', event_time: Math.floor(now / 1000), event_id,
          action_source: 'website', event_source_url: 'https://useproovaai.com.br/pricing',
          user_data: {
            external_id: [hash(uid)], em: email ? [hash(email.trim().toLowerCase())] : undefined,
            fbp: consent.fbp || undefined, fbc: consent.fbc || undefined,
          },
          custom_data: { value, currency: 'BRL' },
        }],
      }),
    });
    if (!result.ok || (await result.json()).events_received !== 1) throw new Error('Meta rejected Purchase');
  } catch (err) {
    await receipt.delete();
    throw err;
  }
}
