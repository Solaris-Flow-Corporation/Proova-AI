import { cache } from 'react';
import { initializeFirebase } from '@/firebase';
import { collection, query, where, getDocs, limit, doc, getDoc } from 'firebase/firestore';
import { isAccessLocked } from '@/lib/trial';
import { ppCaps, ppPlanOf } from '@/lib/pp-plans';
import { proovaAverage } from '@/lib/studio';

export type PublicPP = {
  found: boolean;
  /** Conta sem plano ativo: a página fica offline e não deve ser indexada. */
  locked: boolean;
  slug: string;
  companyName: string;
  themeColor: string;
  logoUrl: string;
  heroSubtitle: string;
  rating: { avg: number; count: number } | null;
  reviews: { author: string; text: string; rating: number }[];
  /** Dados para a página já nascer pronta (SSR). */
  uid: string;
  ownerStatus: string;
  ownerWhatsapp: string;
  googleMapsUrl: string;
  ppData: Record<string, any> | null;
  testimonials: { id: string; userName: string; rating: number; text: string; videoUrl: string; createdAt: number | null }[];
};

/** Timestamps do Firestore viram milissegundos, para o objeto poder atravessar o servidor → cliente. */
function plain(v: any): any {
  if (v == null || typeof v !== 'object') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (Array.isArray(v)) return v.map(plain);
  const out: Record<string, any> = {};
  for (const k of Object.keys(v)) out[k] = plain(v[k]);
  return out;
}

const EMPTY: PublicPP = { found: false, locked: false, slug: '', companyName: '', themeColor: '#f97316', logoUrl: '', heroSubtitle: '', rating: null, reviews: [], uid: '', ownerStatus: '', ownerWhatsapp: '', googleMapsUrl: '', ppData: null, testimonials: [] };

/** Dados públicos da página (SEO, prévia do link e JSON-LD). Uma busca por requisição, compartilhada entre metadados, imagem e página. */
export const getPublicPP = cache(async (rawSlug: string): Promise<PublicPP> => {
  try {
    const slug = decodeURIComponent(rawSlug).toLowerCase().trim();
    const { firestore } = initializeFirebase();
    const snap = await getDocs(query(collection(firestore, 'users'), where('companySlug', '==', slug), limit(1)));
    if (snap.empty) return { ...EMPTY, slug };

    const user = snap.docs[0].data();
    const uid = snap.docs[0].id;
    const base = { ...EMPTY, found: true, slug, companyName: user.companyName || '' };
    if (isAccessLocked(user)) return { ...base, locked: true };

    const [ppSnap, tSnap] = await Promise.all([
      getDoc(doc(firestore, 'users', uid, 'pp', slug)),
      getDocs(query(collection(firestore, 'users', uid, 'testimonials'), where('status', '==', 'approved'))),
    ]);
    const pp = ppSnap.exists() ? ppSnap.data() : {};
    const caps = ppCaps(ppPlanOf(user.membershipStatus || ''));
    const selected: string[] = pp.selectedTestimonialIds || [];
    const shown = tSnap.docs
      .map(d => ({ id: d.id, ...(d.data() as any) }))
      .filter(t => selected.includes(t.id))
      .slice(0, caps.selectionLimit);

    return {
      ...base,
      uid,
      ownerStatus: String(user.membershipStatus || ''),
      ownerWhatsapp: String(user.contactWhatsapp || ''),
      googleMapsUrl: String(user.googleMapsUrl || ''),
      ppData: plain(pp),
      testimonials: tSnap.docs.map(d => {
        const t: any = d.data();
        return { id: d.id, userName: String(t.userName || ''), rating: Number(t.rating) || 5, text: String(t.text || ''), videoUrl: String(t.videoUrl || ''), createdAt: t.createdAt?.toMillis?.() ?? null };
      }),
      themeColor: pp.themeColor || '#f97316',
      logoUrl: String(pp.logoUrl || user.logoUrl || ''),
      heroSubtitle: String(pp.heroSubtitle || '').replace(/<[^>]*>/g, '').trim(),
      rating: proovaAverage(tSnap.docs.map(d => d.data() as any)),
      reviews: shown
        .filter(t => t.text && t.text !== '(Depoimento em Vídeo)')
        .slice(0, 5)
        .map(t => ({ author: String(t.userName || 'Cliente'), text: String(t.text), rating: Number(t.rating) || 5 })),
    };
  } catch (e) {
    console.error('[pp-public] falhou:', (e as Error).message);
    return { ...EMPTY };
  }
});
