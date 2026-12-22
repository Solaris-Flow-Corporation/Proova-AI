import { adminAuth, adminDb } from '@/lib/firebase-admin';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  const auth = token && await adminAuth().verifyIdToken(token).catch(() => null);
  if (!auth || auth.firebase.sign_in_provider === 'anonymous') return new Response(null, { status: 401 });
  const data = await req.json().catch(() => null);
  if (typeof data?.enable !== 'boolean') return new Response(null, { status: 400 });
  const ref = adminDb().collection('meta_consents').doc(auth.uid);
  const valid = (v: unknown) => typeof v === 'string' && /^fb\.\d\.\d{13}\.[\w.-]{1,500}$/.test(v) ? v : null;
  if (data.enable) await ref.set({ at: Date.now(), fbp: valid(data.fbp), fbc: valid(data.fbc) });
  else await ref.delete();
  return new Response(null, { status: 204 });
}
