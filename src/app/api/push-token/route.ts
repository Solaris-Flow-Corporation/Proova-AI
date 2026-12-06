import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { deviceId } from '@/lib/push-devices';

/**
 * [Legado] O app agora grava direto em users/{uid}/devices (ver push-devices-client). Esta rota fica só
 * para abas abertas com a versão antiga e pode ser removida depois.
 */
export async function POST(req: Request) {
  const idToken = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad_request' }, { status: 400 }); }
  const token = body?.token;
  if (typeof token !== 'string' || token.length < 20 || token.length > 400) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  try {
    await adminDb().doc(`users/${uid}/devices/${deviceId(token)}`).set({ token, ua: 'api', lastSeenAt: FieldValue.serverTimestamp() }, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[push-token]', e);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}

/** Remove o token de push deste aparelho (usuário desativou os avisos no menu). */
export async function DELETE(req: Request) {
  const idToken = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(idToken)).uid; } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad_request' }, { status: 400 }); }
  const token = body?.token;
  if (typeof token !== 'string' || token.length < 20 || token.length > 400) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  try {
    await adminDb().doc(`users/${uid}/devices/${deviceId(token)}`).delete();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[push-token:delete]', e);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
