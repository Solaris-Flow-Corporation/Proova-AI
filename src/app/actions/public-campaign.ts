'use server';

import { adminDb } from '@/lib/firebase-admin';
import { ledgerPath, offers, readLedger, summary } from '@/lib/billing/founders';
import type { CampaignState } from '@/lib/read-campaign';

// Mesma consulta pública para a API e para a recuperação da landing.
// Nunca retorna o livro de assinantes, os links de checkout ou dados de uma conta.
export async function publicCampaign(): Promise<CampaignState> {
  if (!offers()) return { enabled: false, available: false, badge: null };
  const book = readLedger((await adminDb().doc(ledgerPath).get()).data());
  return summary(book);
}
