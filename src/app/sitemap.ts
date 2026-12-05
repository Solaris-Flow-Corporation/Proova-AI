import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site';
import { adminDb } from '@/lib/firebase-admin';
import { isAccessLocked } from '@/lib/trial';

export const revalidate = 86400;

/** Páginas públicas (/pp) de contas com plano ativo e página configurada. Falha em silêncio: o sitemap fixo continua valendo. */
async function publicPages(): Promise<MetadataRoute.Sitemap> {
  try {
    const snap = await adminDb().collection('users').where('companySlug', '>', '').limit(1000).get();
    const owners = snap.docs.filter(d => !isAccessLocked(d.data()));
    if (!owners.length) return [];
    const ppDocs = await adminDb().getAll(...owners.map(d => adminDb().doc(`users/${d.id}/pp/${d.data().companySlug}`)));
    return owners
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
