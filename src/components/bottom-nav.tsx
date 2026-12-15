'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, Gem, Inbox, LayoutGrid, Settings } from 'lucide-react';
import { useActiveBusiness } from '@/hooks/use-business';

/**
 * Menu inferior arredondado (bolha que desliza sobre o item ativo) com os atalhos mais importantes do painel.
 * Aparece só nas telas do painel e só para quem está logado.
 */
const TABS = [
  { label: 'Início', href: '/dash', icon: LayoutGrid },
  { label: 'Inbox', href: '/private', icon: Inbox },
  { label: 'Métricas', href: '/metrics', icon: BarChart3 },
  { label: 'Planos', href: '/pricing', icon: Gem },
  { label: 'Ajustes', href: '/settings', icon: Settings },
] as const;

/** Telas onde o menu aparece (as 5 do menu + telas irmãs do painel). */
const SHOW_ON = ['/dash', '/private', '/metrics', '/pricing', '/settings', '/social-cards', '/widgets', '/support', '/ppeditor'];

export function BottomNav() {
  const pathname = usePathname() || '';
  const router = useRouter();
  const { user, business } = useActiveBusiness();
  const visible = !!user && SHOW_ON.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const active = TABS.findIndex((t) => pathname === t.href || pathname.startsWith(t.href + '/'));
  const inboxBadge = Number((business as any)?.inboxNewCount) || 0;

  // Reserva espaço no fim da página para o menu não cobrir o conteúdo.
  useEffect(() => {
    document.body.classList.toggle('has-bottom-nav', visible);
    return () => document.body.classList.remove('has-bottom-nav');
  }, [visible]);

  if (!visible) return null;
  const ActiveIcon = active >= 0 ? TABS[active].icon : null;

  return (
    <div className="pbn-wrap" role="navigation" aria-label="Menu principal">
      <nav className="pbn-bar">
        <div className="pbn-slider" style={{ left: `${Math.max(active, 0) * 20}%`, opacity: active >= 0 ? 1 : 0 }}>
          <svg className="pbn-notch" viewBox="0 0 92 34" preserveAspectRatio="none" aria-hidden="true">
            <path className="pbn-notch-fill" d="M 0 0 C 22 0, 24 34, 46 34 C 68 34, 70 0, 92 0 Z" />
            <path d="M 0 0 C 22 0, 24 34, 46 34 C 68 34, 70 0, 92 0" fill="none" stroke="rgba(0,0,0,.06)" strokeWidth="1.2" />
          </svg>
          <div className="pbn-bubble">{ActiveIcon && <ActiveIcon key={active} className="pbn-bubble-icon" size={24} strokeWidth={2.4} />}</div>
        </div>
        <div className="pbn-row">
          {TABS.map((t, i) => {
            const Icon = t.icon;
            const showBadge = t.href === '/private' && inboxBadge > 0 && active !== i;
            return (
              <button key={t.href} type="button" aria-label={t.label} aria-current={active === i ? 'page' : undefined}
                onClick={() => { if (active !== i) router.push(t.href); }}
                className={`pbn-tab${active === i ? ' is-active' : ''}`}>
                <span className="pbn-icon relative">
                  <Icon size={24} />
                  {showBadge && <span className="pbn-badge">{inboxBadge > 9 ? '9+' : inboxBadge}</span>}
                </span>
                <span className="pbn-label">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
