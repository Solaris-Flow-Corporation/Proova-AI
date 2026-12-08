import { adminDb } from '@/lib/firebase-admin';

export type AdminSlugTarget = { businessId: string; ownerUid: string };

/** Servidor (firebase-admin): do link (slug) para a empresa. Segue um redirecionamento de link antigo. */
export async function adminResolveSlug(slug: string): Promise<AdminSlugTarget | null> {
  let s = slug;
  for (let i = 0; i < 3; i++) {
    const d = (await adminDb().doc(`slugs/${s}`).get()).data();
    if (!d) return null;
    if (d.type === 'redirect' && d.to) { s = String(d.to); continue; }
    return d.businessId ? { businessId: String(d.businessId), ownerUid: String(d.userId || '') } : null;
  }
  return null;
}

/** Servidor: a empresa e o plano do dono (para limites e recursos). */
export async function adminGetBusiness(businessId: string) {
  const snap = await adminDb().doc(`businesses/${businessId}`).get();
  if (!snap.exists) return null;
  const business = { id: snap.id, ...(snap.data() as Record<string, any>) } as Record<string, any> & { id: string; ownerUid: string };
  const owner = (await adminDb().doc(`users/${business.ownerUid}`).get()).data() || {};
  return { business, owner };
}
