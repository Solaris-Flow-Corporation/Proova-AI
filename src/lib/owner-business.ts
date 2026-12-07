import { adminDb } from '@/lib/firebase-admin';

export type OwnedBusiness = { id: string; data: Record<string, any> };

/**
 * Empresas do dono, a ativa primeiro. Usado pelas ações do servidor que recebem só o ID token do usuário:
 * se o navegador mandar um businessId, só vale se a empresa for DELE (ownerUid == uid).
 */
export async function ownedBusinesses(uid: string, user: Record<string, any> | undefined, businessId?: string | null): Promise<OwnedBusiness[]> {
  const db = adminDb();
  if (businessId) {
    if (businessId.includes('/')) return [];
    const snap = await db.doc(`businesses/${businessId}`).get();
    return snap.exists && snap.data()?.ownerUid === uid ? [{ id: snap.id, data: snap.data()! }] : [];
  }
  const all = await db.collection('businesses').where('ownerUid', '==', uid).limit(20).get();
  const list = all.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, any> }));
  const active = user?.activeBusinessId;
  return list.sort((a, b) => (a.id === active ? -1 : b.id === active ? 1 : 0));
}

/** A empresa pedida (ou a ativa) do dono; null se não existir ou não for dele. */
export async function ownedBusiness(uid: string, user: Record<string, any> | undefined, businessId?: string | null): Promise<OwnedBusiness | null> {
  return (await ownedBusinesses(uid, user, businessId))[0] || null;
}
