import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { validClick } from '@/lib/google-click';
import { Timestamp } from 'firebase-admin/firestore';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  const auth =
    token &&
    (await adminAuth()
      .verifyIdToken(token)
      .catch(() => null));
  if (!auth || auth.firebase.sign_in_provider === 'anonymous') return new Response(null, { status: 401 });
  const data = await req.json().catch(() => null);
  const ref = adminDb().collection('google_ads_consents').doc(auth.uid);
  if (data?.click === null) await ref.delete();
  else {
    const now = Date.now();
    const click = validClick(data?.click, now);
    if (!click) return new Response(null, { status: 400 });
    await ref.set({ click, at: now, expiresAt: Timestamp.fromMillis(now + 86400000) });
  }
  return new Response(null, { status: 204 });
}
