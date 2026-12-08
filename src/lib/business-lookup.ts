import { doc, getDoc, type Firestore } from 'firebase/firestore';

export type SlugTarget =
  | { kind: 'business'; businessId: string; ownerUid: string; type?: string }
  | { kind: 'redirect'; to: string };

/** Quem é o dono do link (slug)? Empresa, redirecionamento de um link antigo, ou nada. SDK do navegador (serve no servidor também). */
export async function resolveSlug(db: Firestore, slug: string): Promise<SlugTarget | null> {
  const snap = await getDoc(doc(db, 'slugs', slug));
  const d = snap.data();
  if (!d) return null;
  if (d.type === 'redirect' && d.to) return { kind: 'redirect', to: String(d.to) };
  if (!d.businessId) return null;
  return { kind: 'business', businessId: String(d.businessId), ownerUid: String(d.userId || ''), type: d.type };
}
