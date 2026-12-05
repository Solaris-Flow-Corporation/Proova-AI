import { Metadata } from 'next';
import PPClient from './PPClient';
import { SITE_URL } from '@/lib/site';
import { getPublicPP } from '@/lib/pp-public';
import { getSlugRedirect } from '@/lib/slug-redirect';
import { permanentRedirect } from 'next/navigation';

/** HTML pronto no servidor, renovado a cada 5 min; o cliente segue ouvindo o Firestore para mudanças ao vivo. */
export const revalidate = 300;

/** Título, descrição, canonical e indexação da página pública. A imagem de prévia vem de opengraph-image.tsx. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const pp = await getPublicPP(rawSlug);

  if (!pp.found || pp.locked) {
    return {
      title: 'Avaliações de clientes | Proova AI',
      description: 'Confira a reputação e os depoimentos reais desta empresa no Proova AI.',
      robots: { index: false, follow: false },
    };
  }

  const url = `${SITE_URL}/pp/${encodeURIComponent(pp.slug)}`;
  const title = `${pp.companyName} — avaliações de clientes | Proova AI`;
  const description = pp.rating
    ? `${pp.companyName} tem nota ${pp.rating.avg.toFixed(1).replace('.', ',')} em ${pp.rating.count} avaliações de clientes. Confira os depoimentos reais e verificados.`
    : `Confira o que os clientes estão dizendo sobre ${pp.companyName}. Depoimentos reais e verificados.`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website', siteName: 'Proova AI', locale: 'pt_BR' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function PublicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pp = await getPublicPP(slug);
  // Link antigo (a empresa trocou de link): redireciona para o atual.
  if (!pp.found) {
    const to = await getSlugRedirect(slug);
    if (to) permanentRedirect(`/pp/${encodeURIComponent(to)}`);
  }

  // Dados estruturados: só com nota real (mínimo de avaliações) e depoimentos aprovados que a página exibe.
  const jsonLd = pp.found && !pp.locked && pp.rating ? {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: pp.companyName,
    url: `${SITE_URL}/pp/${encodeURIComponent(pp.slug)}`,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: Number(pp.rating.avg.toFixed(1)),
      reviewCount: pp.rating.count,
      bestRating: 5,
      worstRating: 1,
    },
    review: pp.reviews.map(r => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.author },
      reviewBody: r.text,
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    })),
  } : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // "<" escapado para o texto de um depoimento nunca fechar a tag <script>
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
      <PPClient slug={slug} initial={pp.found || pp.locked ? pp : null} />
    </>
  );
}
