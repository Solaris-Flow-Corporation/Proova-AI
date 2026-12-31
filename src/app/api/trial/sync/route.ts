import { NextResponse } from 'next/server';
import { expireTrial } from '@/lib/account-jobs';
import { adminAuth, adminDb } from '@/lib/firebase-admin';

/**
 * Chamada pelo painel de contas que ainda estão em um teste ANTIGO ('trial'): se a data de fim já passou,
 * marca a conta como 'expired'. Não inicia teste nenhum (o Proova é 100% pago). Autenticada pelo ID token.
 */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(token)).uid;
  } catch {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  return NextResponse.json({ status: (await expireTrial(adminDb(), uid)).status });
}
