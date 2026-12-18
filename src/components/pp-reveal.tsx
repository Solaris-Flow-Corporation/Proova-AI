'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MotionData } from '@/lib/studio';

const ENTER_FROM: Record<string, CSSProperties> = {
  fade: { opacity: 0 },
  up: { opacity: 0, transform: 'translateY(48px)' },
  left: { opacity: 0, transform: 'translateX(-56px)' },
  right: { opacity: 0, transform: 'translateX(56px)' },
  zoom: { opacity: 0, transform: 'scale(0.92)' },
  blur: { opacity: 0, filter: 'blur(8px)' },
};
const EXIT_TO: Record<string, CSSProperties> = {
  fade: { opacity: 0 },
  up: { opacity: 0, transform: 'translateY(-40px)' },
  zoom: { opacity: 0, transform: 'scale(0.94)' },
  blur: { opacity: 0, filter: 'blur(8px)' },
};
const DURATION = { fast: 400, normal: 700, slow: 1100 } as const;
/** Fração da altura da tela ignorada na borda de baixo (e 60% dela no topo) antes de disparar a animação. */
const EDGE = 0.18;
const SHOWN: CSSProperties = { opacity: 1, transform: 'none', filter: 'none' };

/**
 * Anima a entrada (ao aparecer na tela) e a saída (ao passar por cima, rolando para baixo) de um trecho da página.
 * Sem animação configurada, ou com "reduzir movimento" no aparelho, não faz nada. Sem JavaScript o conteúdo
 * já vem visível, então buscadores e leitores de tela não perdem texto.
 */
export function Reveal({ motion, delay = 0, className, children }: { motion: MotionData; delay?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'shown' | 'hidden' | 'exited'>('shown');
  const active = motion.enter !== 'none' || motion.exit !== 'none';

  useEffect(() => {
    const el = ref.current;
    if (!active || !el || typeof IntersectionObserver === 'undefined') { setState('shown'); return; }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setState('shown'); return; }
    // Entrada inicial: esconde (sem animar) e revela no quadro seguinte; fora da tela, espera o observador.
    setState('hidden');
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * (1 - EDGE) && r.bottom > 0) setState('shown');
    }); });
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setState('shown');
      else setState(e.boundingClientRect.top < 0 ? 'exited' : 'hidden');
    // A "zona de leitura" ignora as bordas da tela: a entrada começa dentro da área visível (e não colada na borda de baixo), e a saída acontece à vista, perto do topo.
    }, { threshold: 0, rootMargin: `-${EDGE * 100 * 0.6}% 0px -${EDGE * 100}% 0px` });
    io.observe(el);
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); io.disconnect(); };
  }, [active, motion.enter, motion.exit]);

  let style: CSSProperties = SHOWN;
  if (active) {
    if (state === 'hidden' && motion.enter !== 'none') style = ENTER_FROM[motion.enter];
    else if (state === 'exited' && motion.exit !== 'none') style = EXIT_TO[motion.exit];
    else if (state === 'exited' && motion.enter !== 'none') style = SHOWN;
  }
  const d = DURATION[motion.speed] ?? 700;
  return (
    <div
      ref={ref}
      className={className}
      style={active ? { ...SHOWN, ...style, transition: `opacity ${d}ms ease, transform ${d}ms cubic-bezier(.22,.61,.36,1), filter ${d}ms ease`, transitionDelay: state === 'shown' ? `${delay}ms` : '0ms' } : undefined}
    >
      {children}
    </div>
  );
}
