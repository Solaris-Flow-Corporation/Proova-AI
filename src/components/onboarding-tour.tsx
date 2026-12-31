'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { tourLayout } from '@/lib/tour-layout';
import { cn } from '@/lib/utils';

export type TourStep = {
  /** Valor do atributo data-tour do elemento em destaque. Sem target = bolha centralizada. */
  target?: string;
  title: string;
  text: string;
  /** Chamado ao entrar no passo (ex.: trocar de aba para o alvo aparecer). */
  onEnter?: () => void;
};

function findTarget(key?: string) {
  if (!key) return null;
  return (
    Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`)).find(
      (el) =>
        el.getClientRects().length &&
        el.offsetWidth &&
        el.offsetHeight &&
        getComputedStyle(el).visibility !== 'hidden',
    ) ?? null
  );
}

export function OnboardingTour({
  steps,
  onFinish,
  immediate = false,
}: {
  steps: TourStep[];
  onFinish: () => void;
  immediate?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const delay = !immediate && /^\/(dash|settings)(\/|$)/.test(window.location.pathname) ? 900 : 0;
    const timer = window.setTimeout(() => setMounted(true), delay);
    return () => window.clearTimeout(timer);
  }, [immediate]);
  return mounted ? <TourDialog steps={steps} onFinish={onFinish} /> : null;
}

function TourDialog({ steps, onFinish }: { steps: TourStep[]; onFinish: () => void }) {
  // Fixar o roteiro ao abrir evita saltos quando dados em tempo real chegam.
  const [available, setAvailable] = useState(() =>
    steps.filter((s) => !s.target || s.onEnter || findTarget(s.target)),
  );
  const [index, setIndex] = useState(0);
  const step = available[index];
  const isLast = index === available.length - 1;
  const card = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ReturnType<typeof tourLayout>>();
  const next = useCallback(
    () => (isLast ? onFinish() : setIndex((i) => Math.min(i + 1, available.length - 1))),
    [isLast, onFinish, available.length],
  );
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  useEffect(() => {
    if (!available.length) onFinish();
  }, [available.length, onFinish]);

  useLayoutEffect(() => {
    const prior = document.activeElement;
    return () => {
      if (prior instanceof HTMLElement && prior.isConnected) prior.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const box = card.current;
    if (!step || !box) return;
    step.onEnter?.();
    box.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    let target: HTMLElement | null = null;
    let frame = 0,
      timeout = 0;
    const observer = new ResizeObserver(schedule);
    observer.observe(box);
    observer.observe(box.querySelector('h3')!);
    observer.observe(box.querySelector('[data-tour-body] p')!);
    function measure() {
      if (!box || !step) return;
      const el = findTarget(step.target);
      if (el !== target) {
        if (target) observer.unobserve(target);
        target = el;
        if (el) {
          observer.observe(el);
          const bounds = el.getBoundingClientRect();
          if (
            !el.closest('.pbn-wrap') &&
            !el.closest('header.fixed') &&
            (bounds.top < 100 || bounds.bottom > window.innerHeight - 98)
          ) {
            el.scrollIntoView({
              block: bounds.height > window.innerHeight * 0.55 ? 'start' : 'center',
              inline: 'nearest',
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            });
          }
        }
      }
      if (step.target && !el) {
        if (!timeout)
          timeout = window.setTimeout(() => {
            if (findTarget(step.target)) return;
            setAvailable((list) => list.filter((s) => s !== step));
            setIndex((i) => Math.max(0, Math.min(i, available.length - 2)));
          }, 750);
      } else {
        clearTimeout(timeout);
        timeout = 0;
      }
      const view = {
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? window.innerWidth,
        height: viewport?.height ?? window.innerHeight,
      };
      const rect = el?.getBoundingClientRect();
      const lift = el?.matches('.pbn-tab.is-active') ? 16 : 0;
      // Um alvo alto pode passar atrás do cabeçalho e da barra inferior durante o scroll.
      const header = document.querySelector('header.fixed');
      const nav = document.querySelector('.pbn-wrap');
      const top = rect
        ? Math.max(
            rect.top - lift,
            header && !header.contains(el) ? header.getBoundingClientRect().bottom : view.top,
          )
        : 0;
      const bottom = rect
        ? Math.min(
            rect.bottom,
            nav && !nav.contains(el) ? nav.getBoundingClientRect().top : view.top + view.height,
          )
        : 0;
      const bounds =
        rect && bottom > top ? { left: rect.left, top, width: rect.width, height: bottom - top } : null;
      const body = box.querySelector<HTMLElement>('[data-tour-body]')!;
      setLayout(tourLayout(view, bounds, box.offsetHeight + body.scrollHeight - body.clientHeight));
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    measure();
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, { subtree: true, childList: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    document.addEventListener('animationend', schedule, true);
    return () => {
      mutations.disconnect();
      observer.disconnect();
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      document.removeEventListener('animationend', schedule, true);
    };
  }, [step, available.length]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Tab') {
        const buttons = Array.from(card.current?.querySelectorAll('button') ?? []);
        const first = buttons[0],
          last = buttons.at(-1);
        if (e.shiftKey && (document.activeElement === first || document.activeElement === card.current)) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
        return;
      }
      if (e.key === 'Escape') onFinish();
      else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target === card.current)) {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') prev();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onFinish]);
  if (!step) return null;
  const hole = layout?.hole;
  const bubbleStyle = layout?.bubble ?? {
    opacity: 0,
    width: 'min(340px, calc(100vw - 24px))',
  };
  const panel = 'fixed bg-black/55 backdrop-blur-[6px]';
  return createPortal(
    <div
      className="fixed inset-0 z-[400] overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Como funciona"
    >
      {/* Fundo desfocado em volta do alvo (o alvo fica nítido) */}
      {hole ? (
        <>
          <div className={panel} style={{ top: 0, left: 0, right: 0, height: hole.top }} />
          <div className={panel} style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }} />
          <div className={panel} style={{ top: hole.top, left: 0, width: hole.left, height: hole.height }} />
          <div
            className={panel}
            style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }}
          />
          <div
            className="fixed rounded-2xl ring-2 ring-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.25)] pointer-events-none"
            style={hole}
          />
        </>
      ) : (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-[6px]" />
      )}

      {/* Bolha de informações */}
      <div
        key={step.target || step.title}
        ref={card}
        tabIndex={-1}
        data-tour-dialog=""
        className="fixed flex flex-col rounded-3xl border border-primary/20 bg-card text-card-foreground p-4 sm:p-5 shadow-2xl outline-none"
        style={bubbleStyle}
      >
        <button
          type="button"
          onClick={onFinish}
          aria-label="Pular tour"
          className="absolute right-2 top-2 rounded-lg p-2 text-muted-foreground hover:text-primary transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
        <p className="text-[9px] font-black uppercase tracking-widest text-primary">
          Passo {index + 1} de {available.length}
        </p>
        <div data-tour-body="" aria-live="polite" className="min-h-0 overflow-y-auto overscroll-contain">
          <h3 className="mt-1 pr-6 text-lg font-black font-headline tracking-tight">{step.title}</h3>
          <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">{step.text}</p>
        </div>

        <div className="mt-3 flex shrink-0 items-center gap-1.5">
          {available.map((_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index ? 'w-5 bg-primary' : 'w-1.5 bg-primary/25',
              )}
            />
          ))}
        </div>

        <div className="mt-3 flex shrink-0 items-center justify-between gap-1">
          <button
            type="button"
            onClick={onFinish}
            className="text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
          >
            Pular
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={prev}
                className="rounded-xl gap-1 max-sm:px-2"
              >
                <ChevronLeft className="h-4 w-4" /> Voltar
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={next}
              className="rounded-xl gap-1 max-sm:px-2 font-black"
            >
              {isLast ? 'Concluir' : 'Próximo'} {!isLast && <ChevronRight className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
