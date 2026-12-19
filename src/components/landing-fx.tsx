'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Respeita quem pediu menos movimento no sistema. */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Marca como "visto" quando o elemento entra na tela (uma vez). */
function useInView<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      io.disconnect();
    }, { threshold, rootMargin: '0px 0px 32px' });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, seen };
}

/** Entrada suave ao rolar (sobe + aparece). `delay` em ms cria o efeito em cascata. */
export function Reveal({ children, delay = 0, className, as: Tag = 'div' }: {
  children?: ReactNode;
  delay?: number;
  className?: string;
  as?: 'div' | 'li' | 'header' | 'article' | 'section';
}) {
  const { ref, seen } = useInView<HTMLElement>(0);
  return (
    <Tag ref={(element: HTMLElement | null) => { ref.current = element; }} className={cn('lp-reveal', className)} data-seen={seen} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}

/** Card que inclina em 3D com o mouse e tem um brilho que segue o cursor (só em telas com mouse). */
export function TiltCard({ children, className, max = 4 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  const frame = useRef(0);
  useEffect(() => {
    if (reduced && ref.current) ref.current.style.transform = '';
    return () => cancelAnimationFrame(frame.current);
  }, [reduced]);
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduced || e.pointerType !== 'mouse') return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const x = (clientX - r.left) / r.width;
      const y = (clientY - r.top) / r.height;
      el.style.transform = `perspective(1100px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) translateY(-4px)`;
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
    });
  };
  const onLeave = () => {
    cancelAnimationFrame(frame.current);
    if (ref.current) ref.current.style.transform = '';
  };

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerCancel={onLeave}
      style={{ transformStyle: 'preserve-3d' }}
      className={cn('group/tilt relative transition-transform duration-200 ease-out', className)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] opacity-0 motion-safe:group-hover/tilt:opacity-100 transition-opacity duration-300"
        style={{ background: 'radial-gradient(260px circle at var(--mx,50%) var(--my,50%), hsl(var(--primary) / 0.08), transparent 60%)' }}
      />
      {children}
    </div>
  );
}

/** Número que sobe até o valor quando aparece na tela. */
export function CountUp({ to, prefix = '', suffix = '', duration = 1400, decimals = 0 }: { to: number; prefix?: string; suffix?: string; duration?: number; decimals?: number }) {
  const { ref, seen } = useInView<HTMLSpanElement>(0.4);
  const reduced = usePrefersReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!seen) return;
    if (reduced) { setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      setV(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, reduced, to, duration]);
  return <span ref={ref} className="tabular-nums">{prefix}{v.toFixed(decimals).replace('.', ',')}{suffix}</span>;
}

/** Barra fina no topo que mostra quanto da página já foi lida. */
export function ScrollProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        setP(h > 0 ? Math.min(1, window.scrollY / h) : 0);
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div aria-hidden className="fixed top-0 left-0 right-0 h-[3px] z-[110] pointer-events-none">
      <div className="h-full origin-left bg-gradient-to-r from-primary via-violet-400 to-primary" style={{ transform: `scaleX(${p})` }} />
    </div>
  );
}

/** As curvas ficam atrás do player e não fazem parte da área de clique. */
export function VideoBackdrop() {
  return (
    <div aria-hidden="true" className="lp-backdrop pointer-events-none absolute inset-0 overflow-hidden rounded-[2rem]">
      <svg viewBox="0 0 600 480" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none">
        <g stroke="white" strokeWidth="0.85">
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} opacity={0.1 + i * 0.018}
              d={`M-10 ${90 - i * 9} C200 ${-130 + i * 9}, 375 ${165 - i * 4}, 610 ${-20 + i * 7}`} />
          ))}
        </g>
        <path fill="#8ceaff" opacity=".24" d="M0 330C180 570 370 280 600 444V480H0Z" />
        <path fill="#ecdfff" opacity=".24" d="M0 435C200 360 310 574 600 352V480H0Z" />
        <g stroke="white" strokeWidth="1" opacity=".38">
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M-10 ${421 + i * 8} C130 320, 380 ${585 - i * 6}, 610 ${337 + i * 14}`} />
          ))}
        </g>
      </svg>
    </div>
  );
}
