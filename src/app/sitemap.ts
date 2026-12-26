import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site';
import { adminDb } from '@/lib/firebase-admin';

export const revalidate = 86400;

/** Páginas públicas (/pp) de empresas com plano ativo e página configurada. Falha em silêncio: o sitemap fixo continua valendo. */
async function publicPages(): Promise<MetadataRoute.Sitemap> {
  try {
    const snap = await adminDb().collection('businesses').where('companySlug', '>', '').limit(1000).get();
    const open = snap.docs.filter(d => d.data().ownerLocked !== true);
    if (!open.length) return [];
    const ppDocs = await adminDb().getAll(...open.map(d => adminDb().doc(`businesses/${d.id}/pp/main`)));
    return open
      .filter((_, i) => ppDocs[i].exists && (ppDocs[i].data()?.selectedTestimonialIds || []).length > 0)
      .map(d => ({ url: `${SITE_URL}/pp/${encodeURIComponent(d.data().companySlug)}`, changeFrequency: 'weekly' as const, priority: 0.6 }));
  } catch (e) {
    console.error('[sitemap] /pp falhou:', (e as Error).message);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL
  const pages = await publicPages()

  return [
    {
      url: `${baseUrl}/gerador-qr-code-google`, changeFrequency: "weekly", priority: 0.9,
    },
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/manual`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/signup`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    ...pages,
  ]
}
