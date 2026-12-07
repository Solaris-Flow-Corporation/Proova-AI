import { NextResponse } from 'next/server';
import { syncBusinessesPlan } from '@/lib/business-plan-sync';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';

/**
 * Passo final de "transformar a conta anônima em conta real" (depois do login com Google vinculado no cliente).
 * Confere no servidor que o token já é do Google, tira a conta do modo piloto (volta a 'base' = sem plano) e grava o e-mail
 * da conta, que é o e-mail que a Cakto usa para ativar o plano depois do pagamento. O resto do fluxo (planos, pagamento,
 * ativação pelo webhook) é o que já existe. O cliente não pode escrever esses campos (regras do Firestore).
 */
export async function POST(req: Request) {
  const idToken = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let decoded: any;
  try { decoded = await adminAuth().verifyIdToken(idToken); } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }
  if (decoded?.firebase?.sign_in_provider === 'anonymous' || !decoded.email || decoded.email_verified === false) {
    return NextResponse.json({ error: 'not_linked' }, { status: 403 });
  }
  const uid: string = decoded.uid;

  try {
    const ref = adminDb().doc(`users/${uid}`);
    await adminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      if (snap.data()?.membershipStatus !== 'pilot') return; // já convertida (ou conta normal): nada a fazer
      tx.update(ref, {
        membershipStatus: 'base',
        email: String(decoded.email).toLowerCase(),
        name: decoded.name || snap.data()?.name || 'Usuário Google',
        pilotEndsAt: FieldValue.delete(),
        pilotConvertedAt: FieldValue.serverTimestamp(),
      });
    });
    await syncBusinessesPlan(uid);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[pilot:convert]', (e as Error).message);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
