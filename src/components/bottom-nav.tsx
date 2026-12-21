'use client';

import { BusinessLinks } from './business-links';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, Globe, Headphones, Inbox, LayoutGrid, Link2 } from 'lucide-react';
import { lockReason } from '@/lib/trial';
import { firstSubscription } from '@/lib/dashboard-entry';
import { useActiveBusiness } from '@/hooks/use-business';

/**
 * Menu inferior arredondado (bolha que desliza sobre o item ativo) com os atalhos mais importantes do painel.
 * Aparece só nas telas do painel e só para quem está logado.
 */
const TABS = [
  { tour: 'nav-inbox', label: 'Inbox', href: '/private', hash: '', icon: Inbox },
  { tour: 'nav-collect', label: 'Coleta', href: '/dash', hash: 'coleta', icon: Link2 },
  { tour: 'nav-overview', label: 'Visão geral', href: '/dash', hash: '', icon: LayoutGrid },
  { tour: 'nav-public', label: 'Pág. pública', href: '/dash', hash: 'pagina-publica', icon: Globe },
  { tour: 'nav-support', label: 'Suporte', href: '/support', hash: '', icon: Headphones },
] as const;
const W = 100 / TABS.length;

/** Telas onde o menu aparece (as do menu + telas irmãs do painel). */
const SHOW_ON = ['/dash', '/private', '/metrics', '/pricing', '/settings', '/social-cards', '/widgets', '/support', '/ppeditor'];

function PublicGlobe() {
  return (
    <svg width="20" height="20" viewBox="-208 -208 416 416" fill="none" stroke="currentColor" strokeWidth="39" aria-hidden="true">
      <path d="M0,-173 C95.47869873046875,-173 173,-95.47869873046875 173,0 C173,95.47869873046875 95.47869873046875,173 0,173 C-95.47869873046875,173 -173,95.47869873046875 -173,0 C-173,-95.47869873046875 -95.47869873046875,-173 0,-173z" />
      <path d="M-173 0H173" strokeWidth="31" />
      {[-1, -.5, .5].map(x => (
        <path key={x} data-meridian="" d="M0 -173 A173 173 0 0 1 0 173"
          style={{ transform: `scaleX(${x})`, transformOrigin: 'center' }} vectorEffect="non-scaling-stroke" strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function animateSelection(bubble: HTMLDivElement, tab: typeof TABS[number]['tour']) {
  const icon = bubble.querySelector('svg');
  if (!icon?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const timing = { duration: 660, easing: 'cubic-bezier(.35,0,.2,1)' };
  switch (tab) {
    case 'nav-public':
      // Os meridianos avançam entre as bordas do contorno fixo.
      icon.querySelectorAll('[data-meridian]').forEach((arc, i) => {
        const frames = Array.from({ length: 31 }, (_, step) => {
          const phase = (i + step / 30) / 3;
          return { transform: `scaleX(${-Math.cos(Math.PI * phase)})` };
        });
        arc.animate(frames, timing);
      });
      break;
    case 'nav-collect':
      icon.animate([
        { transform: 'none' },
        { transform: 'skewX(-18deg) scale(1.22,.74) rotate(-12deg)' },
        { transform: 'skewX(12deg) scale(.83,1.17) rotate(8deg)' },
        { transform: 'scale(1.06,.95)' },
        { transform: 'none' },
      ], timing);
      break;
    case 'nav-overview':
      // Cada quadrado avança uma posição no sentido horário.
      icon.querySelectorAll('rect').forEach(rect => {
        const x = Number(rect.getAttribute('x')) < 12;
        const y = Number(rect.getAttribute('y')) < 12;
        const dx = x === y ? (x ? 11 : -11) : 0;
        const dy = x !== y ? (y ? 11 : -11) : 0;
        rect.animate([
          { transform: 'none' },
          { transform: `translate(${dx / 2 + dy / 5}px, ${dy / 2 - dx / 5}px)` },
          { transform: `translate(${dx}px, ${dy}px)` },
        ], timing);
      });
      break;
    case 'nav-inbox':
      bubble.querySelector('[data-file]')?.animate([
        { opacity: 0, transform: 'translateY(-16px) rotate(-12deg)' },
        { opacity: 1, transform: 'translateY(-10px)', offset: .32 },
        { opacity: 1, transform: 'translateY(-4px)', offset: .65 },
        { opacity: 0, transform: 'translateY(3px) scale(.45)' },
      ], timing);
      icon.animate([
        { transform: 'none' },
        { transform: 'translateY(3px) scaleY(.82)', offset: .8 },
        { transform: 'none' },
      ], timing);
      break;
  }
}

export function BottomNav() {
  const pathname = usePathname() || '';
  const router = useRouter();
  const { user, business, userData, loading, needsSetup } = useActiveBusiness();
  const onboarding = (pathname === '/pricing' || pathname === '/dash') &&
    (loading || !userData || userData.id !== user?.uid ||
      (pathname === '/pricing' ? firstSubscription(userData) : lockReason(userData) === 'no_plan'));
  const configuring = (pathname === '/settings' || pathname === '/dash') && (loading || needsSetup);
  const visible = !!user && !configuring && !onboarding && SHOW_ON.some((p) => pathname === p || pathname.startsWith(p + '/'));
  // Atalhos locais em todas as rotas do menu, inclusive os links antigos do painel.
  const [hash, setHash] = useState('');
  useEffect(() => {
    const read = () => setHash(window.location.hash.replace('#', ''));
    read();
    window.addEventListener('hashchange', read);
    window.addEventListener('popstate', read);
    return () => {
      window.removeEventListener('hashchange', read);
      window.removeEventListener('popstate', read);
    };
  }, [pathname]);
  const panel = hash === 'link-coleta' || hash === 'coleta' ? 'coleta'
    : hash === 'bio' || hash === 'pagina-publica' ? 'pagina-publica' : null;
  const active = TABS.findIndex((t) => {
    if (panel) return t.hash === panel;
    if (pathname === '/dash' && hash === 'qr') return t.hash === 'coleta';
    return !t.hash && (pathname === t.href || pathname.startsWith(t.href + '/'));
  });

  function replaceHash(value: string) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + value);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }

  function closePanel() {
    if (window.history.state?.proovaLinks) window.history.back();
    else replaceHash('');
  }

  const bubble = useRef<HTMLDivElement>(null);
  const pending = useRef<number | null>(null);
  useEffect(() => {
    if (!visible || !bubble.current || active < 0 || pending.current !== active) return;
    pending.current = null;
    animateSelection(bubble.current, TABS[active].tour);
  }, [active, visible]);

  const go = (i: number) => {
    pending.current = i === active ? null : i;
    const t = TABS[i];
    if (t.hash) {
      if (t.hash === panel) return;
      const state = { proovaLinks: panel ? !!window.history.state?.proovaLinks : true };
      if (panel) window.history.replaceState(state, '', '#' + t.hash);
      else window.history.pushState(state, '', '#' + t.hash);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      return;
    }
    if (pathname === t.href) {
      if (panel || hash) replaceHash('');
      return;
    }
    router.push(t.href);
  };
  const inboxBadge = Number((business as any)?.inboxNewCount) || 0;

  // Reserva espaço no fim da página para o menu não cobrir o conteúdo.
  useEffect(() => {
    document.body.classList.toggle('has-bottom-nav', visible);
    // Chat (suporte) ocupa a tela inteira acima do menu: sem o espaço extra no fim da página.
    document.body.classList.toggle('bn-flush', visible && pathname.startsWith('/support'));
    return () => { document.body.classList.remove('has-bottom-nav'); document.body.classList.remove('bn-flush'); };
  }, [visible, pathname]);

  if (!visible) return null;
  const ActiveIcon = active >= 0 ? TABS[active].icon : null;

  const navigation = (
    <div className="pbn-wrap" role="navigation" aria-label="Menu principal">
      <nav className="pbn-bar">
        <div className="pbn-slider" style={{ left: `${Math.max(active, 0) * W}%`, width: `${W}%`, opacity: active >= 0 ? 1 : 0 }}>
          <svg className="pbn-notch" viewBox="0 0 92 34" preserveAspectRatio="none" aria-hidden="true">
            <path className="pbn-notch-fill" d="M 0 0 C 22 0, 24 34, 46 34 C 68 34, 70 0, 92 0 Z" />
            <path d="M 0 0 C 22 0, 24 34, 46 34 C 68 34, 70 0, 92 0" fill="none" stroke="rgba(0,0,0,.06)" strokeWidth="1.2" />
          </svg>
          <div ref={bubble} className="pbn-bubble" aria-hidden="true">
            {ActiveIcon === Globe ? <PublicGlobe /> : ActiveIcon && <ActiveIcon key={active} size={20} strokeWidth={2.4} />}
            {ActiveIcon === Inbox && <FileText data-file="" size={12} className="absolute opacity-0" />}
          </div>
        </div>
        <div className="pbn-row">
          {TABS.map((t, i) => {
            const Icon = t.icon;
            const showBadge = t.href === '/private' && inboxBadge > 0 && active !== i;
            return (
              <button key={t.label} data-tour={t.tour} type="button" aria-label={t.label} aria-current={active === i ? 'page' : undefined}
                onClick={() => go(i)}
                className={`pbn-tab${active === i ? ' is-active' : ''}`}>
                <span className="pbn-icon relative">
                  <Icon size={20} />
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

  if (!panel || loading || needsSetup || !business || !user) return navigation;
  return (
    <BusinessLinks key={panel + business.id} panel={panel} business={business} uid={user.uid}
      reminderEnabled={userData?.reminderPush !== false}
      canRemind={['gold', 'enterprise', 'trial', 'pilot'].includes(userData?.membershipStatus)}
      onClose={closePanel}
      onQr={() => pathname === '/dash' ? replaceHash('#qr') : router.push('/dash#qr')}
      onEdit={() => pathname === '/ppeditor' ? replaceHash('') : router.push('/ppeditor')}>
      {navigation}
    </BusinessLinks>
  );
}
