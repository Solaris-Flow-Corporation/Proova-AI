import { ImageResponse } from 'next/og';
import { getPublicPP } from '@/lib/pp-public';

export const alt = 'Avaliações de clientes';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 3600;

/** Imagem de prévia do link (WhatsApp, Instagram, LinkedIn…): nome, nota média e estrelas da empresa. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pp = await getPublicPP(slug);
  const color = /^#[0-9a-fA-F]{6}$/.test(pp.themeColor) ? pp.themeColor : '#f97316';
  const name = pp.found && !pp.locked && pp.companyName ? pp.companyName : 'Proova AI';
  const initial = name.trim().charAt(0).toUpperCase() || 'P';
  const avg = pp.rating?.avg ?? null;
  const full = avg ? Math.round(avg) : 0;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0b0b0f', color: '#fff', padding: 72 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <div style={{ width: 96, height: 96, borderRadius: 28, background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 52, fontWeight: 800 }}>{initial}</div>
          <div style={{ display: 'flex', fontSize: 28, color: '#a1a1aa', letterSpacing: 4, textTransform: 'uppercase' }}>Avaliações de clientes</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div style={{ display: 'flex', fontSize: name.length > 28 ? 68 : 88, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{name}</div>
          {avg ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
              <div style={{ display: 'flex', fontSize: 64, color: '#fbbf24', letterSpacing: 4 }}>
                {'★'.repeat(full)}<span style={{ color: '#3f3f46' }}>{'★'.repeat(5 - full)}</span>
              </div>
              <div style={{ display: 'flex', fontSize: 52, fontWeight: 800 }}>{avg.toFixed(1).replace('.', ',')}</div>
              <div style={{ display: 'flex', fontSize: 30, color: '#a1a1aa' }}>{pp.rating!.count} avaliações</div>
            </div>
          ) : (
            <div style={{ display: 'flex', fontSize: 36, color: '#a1a1aa' }}>Depoimentos reais e verificados de quem já foi atendido</div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 26, color: '#71717a' }}>
          <div style={{ display: 'flex' }}>Depoimentos verificados</div>
          <div style={{ display: 'flex', letterSpacing: 4, textTransform: 'uppercase' }}>Proova AI</div>
        </div>
        <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 10, background: color, display: 'flex' }} />
      </div>
    ),
    size,
  );
}
