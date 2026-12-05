import { ImageResponse } from 'next/og';
import { getPublicPP } from '@/lib/pp-public';

export const alt = 'Avaliações de clientes';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 3600;

const STAR = '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2';

/** Logo da empresa como data URI (só PNG/JPEG/GIF até 1,5 MB). Qualquer falha cai na inicial colorida. */
async function loadLogo(url: string): Promise<string | null> {
  if (!/^https:\/\//i.test(url) || /\.(mp4|webm|mov|webp|svg)(\?|$)/i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    const type = (res.headers.get('content-type') || '').split(';')[0];
    if (!res.ok || !/^image\/(png|jpeg|gif)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 1_500_000) return null;
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch { return null; }
}

function Stars({ filled, size: px, color }: { filled: number; size: number; color: string }) {
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {[0, 1, 2, 3, 4].map(i => (
        <svg key={i} width={px} height={px} viewBox="0 0 24 24">
          <polygon points={STAR} fill={i < filled ? color : '#3f3f46'} />
        </svg>
      ))}
    </div>
  );
}

/** Imagem de prévia do link (WhatsApp, Instagram, LinkedIn…): logo, nome, nota e um depoimento em destaque. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pp = await getPublicPP(slug);
  const color = /^#[0-9a-fA-F]{6}$/.test(pp.themeColor) ? pp.themeColor : '#f97316';
  const ok = pp.found && !pp.locked && !!pp.companyName;
  const name = ok ? pp.companyName : 'Proova AI';
  const initial = name.trim().charAt(0).toUpperCase() || 'P';
  const logo = ok ? await loadLogo(pp.logoUrl) : null;
  const avg = pp.rating?.avg ?? null;

  const best = pp.reviews.filter(r => r.rating >= 4 && r.text.length >= 20).sort((a, b) => b.text.length - a.text.length).find(r => r.text.length <= 160) || pp.reviews.find(r => r.rating >= 4);
  const quote = best ? (best.text.length > 130 ? best.text.slice(0, 127).trimEnd() + '…' : best.text) : '';
  const nameSize = name.length > 30 ? 76 : name.length > 18 ? 92 : 112;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'linear-gradient(135deg, #0b0b0f 0%, #17171d 100%)', color: '#fff', padding: '56px 72px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} width={104} height={104} style={{ width: 104, height: 104, borderRadius: 28, objectFit: 'cover' }} alt="" />
          ) : (
            <div style={{ width: 104, height: 104, borderRadius: 28, background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 58, fontWeight: 800 }}>{initial}</div>
          )}
          <div style={{ display: 'flex', fontSize: 34, color: '#d4d4d8', letterSpacing: 3, textTransform: 'uppercase', fontWeight: 700 }}>Avaliações de clientes</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div style={{ display: 'flex', fontSize: nameSize, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{name}</div>
          {avg ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
              <Stars filled={Math.round(avg)} size={72} color="#fbbf24" />
              <div style={{ display: 'flex', fontSize: 72, fontWeight: 800 }}>{avg.toFixed(1).replace('.', ',')}</div>
              <div style={{ display: 'flex', fontSize: 38, color: '#d4d4d8', fontWeight: 600 }}>{pp.rating!.count} avaliações</div>
            </div>
          ) : (
            <div style={{ display: 'flex', fontSize: 44, color: '#d4d4d8', fontWeight: 600 }}>Depoimentos reais de quem já foi atendido</div>
          )}
          {quote ? (
            <div style={{ display: 'flex', fontSize: 38, color: '#e4e4e7', fontStyle: 'italic', lineHeight: 1.3, borderLeft: `8px solid ${color}`, paddingLeft: 28 }}>“{quote}”</div>
          ) : null}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 30, color: '#a1a1aa', fontWeight: 600 }}>
          <div style={{ display: 'flex' }}>Depoimentos verificados</div>
          <div style={{ display: 'flex', letterSpacing: 4, textTransform: 'uppercase', color: '#fff', fontWeight: 800 }}>Proova AI</div>
        </div>
        <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 12, background: color, display: 'flex' }} />
      </div>
    ),
    size,
  );
}
