'use client';

import Image from 'next/image';

import { PageOffline } from '@/components/page-offline';
import { sanitizeHtml, safeUrl } from '@/lib/safe-html';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  limit, 
  doc, 
  onSnapshot
} from 'firebase/firestore';
import { Card } from '@/components/ui/card';
import { Star, Loader2, Globe, ArrowLeft, CheckCircle2, Clock, Play, ArrowRight, MessageCircle, Bot, Share2, Check, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { trackPPVisit, trackWhatsappClick } from '@/app/actions/stats-actions';
import { LoadingScreen } from '@/components/loading-screen';
import { PPBlock, RatingSummary } from '@/components/pp-blocks';
import { Reveal } from '@/components/pp-reveal';
import { useGoogleRating } from '@/hooks/use-google-rating';
import { normalizeStudio, applyStudioCaps, proovaAverage } from '@/lib/studio';
import { normalizeBrWhatsapp, whatsappLink } from '@/lib/whatsapp';
import { ppCaps } from '@/lib/pp-plans';
import type { PublicPP } from '@/lib/pp-public';
import { SITE_URL } from '@/lib/site';
import { accentVars, textOn } from '@/lib/color';

/** Visitante único por dia: 1 contagem por navegador por dia; o dono e o admin (no próprio navegador) ficam de fora. */
function shouldCountOnce(key: string) {
  try {
    if (localStorage.getItem('proova_owner') || localStorage.getItem('proova_notrack')) return false;
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(key) === today) return false;
    localStorage.setItem(key, today);
    return true;
  } catch { return false; }
}

/** Data do depoimento: aceita Timestamp do Firestore (ao vivo) ou milissegundos (vindo do servidor). Fuso fixo para não divergir entre servidor e navegador. */
function fmtDate(v: any) {
  const ms = v?.toMillis?.() ?? (typeof v === 'number' ? v : null);
  return ms ? new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Agora';
}

/** Vídeo leve: só carrega perto da tela, mostra o primeiro quadro e toca com som ao tocar (nada de autoplay pesado). */
function LazyVideo({ src }: { src: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const vidRef = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = vidRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  };

  return (
    <div ref={boxRef} className="relative aspect-video rounded-2xl overflow-hidden bg-black shadow-lg ring-1 ring-white/10">
      {near && (
        <video
          ref={vidRef}
          src={`${src}#t=0.1`}
          className="w-full h-full object-cover"
          preload="metadata"
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          controls={playing}
        />
      )}
      {!playing && (
        <button type="button" onClick={toggle} aria-label="Assistir ao depoimento em vídeo" className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors">
          <span className="h-14 w-14 rounded-full bg-white/90 text-black flex items-center justify-center shadow-xl">
            <Play className="w-6 h-6 fill-current ml-0.5" />
          </span>
        </button>
      )}
    </div>
  );
}

/** Texto de depoimento: textos longos ficam recolhidos em 5 linhas, com "Ver mais". */
function ReadMore({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <div className="relative">
      <p className={cn("text-foreground/85 font-semibold text-[15px] sm:text-base leading-relaxed italic px-1", long && !open && "line-clamp-5")}>
        "{text}"
      </p>
      {long && (
        <button type="button" onClick={() => setOpen(o => !o)} className="pp-acc mt-1 px-1 text-xs font-bold underline underline-offset-4">
          {open ? 'Ver menos' : 'Ver mais'}
        </button>
      )}
    </div>
  );
}

function TestimonialCard({ t, index = 0, layout, muralIndex, isAnimating, themeColor, secondaryColor }: { t: any; index?: number; layout: string; muralIndex: number; isAnimating: boolean; themeColor: string; secondaryColor: string }) {
  const hasSecondary = !!secondaryColor && secondaryColor !== 'transparent' && secondaryColor !== '';
  const accent = hasSecondary ? secondaryColor : themeColor;
  const side = (index + muralIndex) % 2 === 0 ? 'left' : 'right';

  return (
    <div className="flex flex-col gap-4 w-full">
      <Card 
        key={`${t.id}-${muralIndex}`}
        className={cn(
          "rounded-[1.5rem] p-5 sm:p-6 transition-all duration-700 w-full bg-white dark:bg-black text-black dark:text-white border-none relative z-10",
          layout === 'mural' && !isAnimating && (side === 'left' ? "animate-in fade-in slide-in-from-left-8 duration-700" : "animate-in fade-in slide-in-from-right-8 duration-700"),
          layout === 'popup' && !isAnimating && "animate-in fade-in zoom-in-90 duration-1000"
        )}
        style={{ 
          ...accentVars(accent),
          boxShadow: hasSecondary 
            ? `0 0 35px ${secondaryColor}60, 0 15px 40px -10px rgba(0,0,0,0.2)` 
            : `0 20px 40px -20px ${themeColor}25`,
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-10 w-10 rounded-full flex items-center justify-center shrink-0 text-sm font-black" style={{ backgroundColor: accent, color: textOn(accent) }} aria-hidden="true">
              {(t.userName || '?').trim().charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-sm tracking-tight truncate leading-none">{t.userName}</p>
              <div className="flex gap-0.5 mt-1.5" role="img" aria-label={`${t.rating || 5} de 5 estrelas`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={cn("pp-acc w-4 h-4 fill-current transition-all", i < (t.rating || 5) ? "" : "opacity-10")} aria-hidden="true" />
                ))}
              </div>
            </div>
          </div>

          {t.videoUrl && <LazyVideo src={t.videoUrl} />}

          {t.text && t.text !== '(Depoimento em Vídeo)' && (
            <ReadMore text={t.text} />
          )}

          <div className="pt-4 border-t border-foreground/10 flex items-center justify-between text-foreground/70">
            <div className="flex items-center gap-1.5">
               <Clock className="w-3.5 h-3.5" />
               <span className="text-[11px] font-bold tracking-wide">
                 {fmtDate(t.createdAt)}
               </span>
            </div>
            <div className="flex items-center gap-1.5">
               <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
               <span className="text-[11px] font-bold tracking-wide">Verificado</span>
            </div>
          </div>
        </div>
      </Card>

    </div>
  );
}

export default function PPClient({ slug, initial }: { slug: string; initial?: PublicPP | null }) {
  const db = useFirestore();
  const { user } = useUser();

  // Com `initial` (vindo do servidor) a página já nasce completa; o Firestore só mantém tudo atualizado ao vivo.
  const ready = !!initial?.found && !initial.locked;
  const [isLoading, setIsLoading] = useState(!initial);
  const [savedPP, setPPData] = useState<any>(ready ? initial!.ppData : null);
  // Modo pré-visualização (iframe do editor, ?preview=1): mostra o rascunho enviado pelo editor, sem contar visitas.
  const [isPreview, setIsPreview] = useState(false);
  const [draftPP, setDraftPP] = useState<any>(null);
  const ppData = isPreview && draftPP ? draftPP : savedPP;
  const [allTestimonials, setAllTestimonials] = useState<any[]>(ready ? initial!.testimonials : []);
  const [businessId, setTargetUserId] = useState<string | null>(ready ? initial!.businessId : null);
  const [muralIndex, setMuralIndex] = useState(0);
  const [isStandalone, setIsStandalone] = useState(false);
  const [companyName, setCompanyName] = useState(ready ? initial!.companyName : '');
  const [ownerPlan, setOwnerPlan] = useState(ready ? initial!.ownerPlan : 'free');
  const [ownerLocked, setOwnerLocked] = useState(!!initial?.locked);
  const [ownerWhatsapp, setOwnerWhatsapp] = useState(ready ? initial!.ownerWhatsapp : '');
  const [shared, setShared] = useState(false);
  // Aberta pelo painel (?voltar=1): mostra o botão "Voltar", que retorna à tela anterior. Visitantes não veem.
  const router = useRouter();
  const [fromApp, setFromApp] = useState(false);
  useEffect(() => { setFromApp(new URLSearchParams(window.location.search).get('voltar') === '1'); }, []);
  const goBack = () => { if (window.history.length > 1) router.back(); else router.push('/ppeditor'); };
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [api, setApi] = useState<CarouselApi>();

  useEffect(() => {
    if (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('preview') !== '1' || window.parent === window) return;
    setIsPreview(true);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'proova-pp-draft' || typeof e.data.pp !== 'object') return;
      setDraftPP(e.data.pp);
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'proova-pp-ready' }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsStandalone(window.matchMedia('(display-mode: standalone)').matches);
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
  }, []);

  useEffect(() => {
    // Dados já vieram do servidor: só contabiliza a visita.
    if (ready) {
      if (!new URLSearchParams(window.location.search).has('preview') && shouldCountOnce(`pp_visited_${initial!.businessId}`)) trackPPVisit(initial!.businessId);
      return;
    }
    if (initial?.locked) return;
    async function resolveSlug() {
      if (!db || !slug) return;
      try {
        setIsLoading(true);
        const decodedSlug = decodeURIComponent(slug).toLowerCase().trim();
        const bizRef = collection(db, 'businesses');
        const q1 = query(bizRef, where('companySlug', '==', decodedSlug), limit(1));
        const snap1 = await getDocs(q1);
        if (!snap1.empty) {
          if (snap1.docs[0].data().ownerLocked === true) { setOwnerLocked(true); return; }
          const uId = snap1.docs[0].id;
          setTargetUserId(uId);
          setCompanyName(snap1.docs[0].data().companyName);
          setOwnerPlan(snap1.docs[0].data().ownerPlan || 'free');
          setOwnerWhatsapp(snap1.docs[0].data().contactWhatsapp || '');

          if (!new URLSearchParams(window.location.search).has('preview') && shouldCountOnce(`pp_visited_${uId}`)) trackPPVisit(uId);
        }
      } catch (err) {
        console.error("Erro ao resolver slug:", err);
      } finally {
        setIsLoading(false);
      }
    }
    resolveSlug();
  }, [db, slug, ready, initial]);

  useEffect(() => {
    if (!db || !businessId || !slug) return;
    const decodedSlug = decodeURIComponent(slug).toLowerCase().trim();
    const ppRef = doc(db, 'businesses', businessId, 'pp', 'main');
    const unsubPP = onSnapshot(ppRef, (docSnap) => {
      if (docSnap.exists()) setPPData(docSnap.data());
    });
    const testimonialsRef = collection(db, 'businesses', businessId, 'testimonials');
    const tQuery = query(testimonialsRef, where('status', '==', 'approved'));
    const unsubTestimonials = onSnapshot(tQuery, (snapshot) => {
      setAllTestimonials(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => { unsubPP(); unsubTestimonials(); if (touchTimer.current) clearTimeout(touchTimer.current); };
  }, [db, businessId, slug]);

  // Limites do plano ATUAL do dono (quem faz downgrade deixa de exibir o que o plano não cobre).
  const caps = useMemo(() => ppCaps(ownerPlan as any), [ownerPlan]);

  const filteredTestimonials = useMemo(() => {
    if (!ppData || !allTestimonials.length) return [];
    const selectedIds = ppData.selectedTestimonialIds || [];
    return allTestimonials.filter(t => selectedIds.includes(t.id)).slice(0, caps.selectionLimit);
  }, [ppData, allTestimonials, caps]);

  const baseLayout = caps.layouts.includes(ppData?.layout) ? ppData.layout : 'grid';
  // Quem pede menos movimento vê todos os depoimentos na grade, sem troca automática.
  const layout = reducedMotion && (baseLayout === 'mural' || baseLayout === 'popup') ? 'grid' : baseLayout;
  const autoRotate = !paused && !reducedMotion;
  const themeColor = ppData?.themeColor || '#f97316';
  const secondaryColor = caps.secondaryColor ? (ppData?.secondaryColor || '') : '';
  const logoUrl = ppData?.logoUrl || '';
  const heroTitle = ppData?.heroTitle || `O que dizem sobre ${companyName || 'nós'}`;
  const heroSubtitle = ppData?.heroSubtitle || '';
  const testimonialsTitle = ppData?.testimonialsTitle || '';
  const footerText = ppData?.footerText || `${new Date().getFullYear()} ${companyName || ''}`;
  const showProovaBranding = caps.removeBranding ? ppData?.showLogo !== false : true;
  const whatsappEnabled = caps.whatsappButton && (ppData?.whatsappEnabled || false);
  // O WhatsApp cadastrado na conta (configurações/dash) vale primeiro; o do editor é reserva.
  const whatsappNumber = (isPreview && draftPP ? normalizeBrWhatsapp(ppData?.whatsappNumber) : null) || normalizeBrWhatsapp(ownerWhatsapp) || ppData?.whatsappNumber || '';
  const externalSiteUrl = caps.externalSite ? (ppData?.externalSiteUrl || '') : '';
  const externalSiteButtonText = ppData?.externalSiteButtonText || 'Visitar Site Oficial';
  const customSections = (ppData?.customSections || []).slice(0, caps.customSections);
  const studio = useMemo(() => applyStudioCaps(normalizeStudio(ppData?.studio), caps), [ppData, caps]);
  const googleRating = useGoogleRating(studio.showRating ? businessId : null);
  const proovaRating = useMemo(() => (studio.showRating ? proovaAverage(allTestimonials) : null), [studio.showRating, allTestimonials]);

  const isVideoLogo = useMemo(() => {
    if (!logoUrl) return false;
    const url = logoUrl.toLowerCase();
    return url.includes('.mp4') || url.includes('.webm') || url.includes('.mov');
  }, [logoUrl]);

  useEffect(() => {
    if (autoRotate && (layout === 'mural' || layout === 'popup' || layout === 'carousel') && filteredTestimonials.length > 0) {
      const interval = setInterval(() => {
        setIsAnimating(true);
        setTimeout(() => {
          setMuralIndex(prev => (prev + 1) % filteredTestimonials.length);
          setIsAnimating(false);
        }, 500); 
      }, layout === 'popup' ? 8000 : 6000);
      return () => clearInterval(interval);
    }
  }, [layout, filteredTestimonials, autoRotate]);

  useEffect(() => {
    if (!api || layout !== 'carousel' || !autoRotate) return;
    const interval = setInterval(() => api.scrollNext(), 5000);
    return () => clearInterval(interval);
  }, [api, layout, autoRotate]);

  const visibleDisplayPool = useMemo(() => {
    if (filteredTestimonials.length === 0) return [];
    if (layout === 'mural') {
      const slice = [];
      for (let i = 0; i < Math.min(2, filteredTestimonials.length); i++) {
        slice.push(filteredTestimonials[(muralIndex + i) % filteredTestimonials.length]);
      }
      return slice;
    }
    if (layout === 'carousel' || layout === 'popup') return [filteredTestimonials[muralIndex % filteredTestimonials.length]];
    return filteredTestimonials;
  }, [filteredTestimonials, muralIndex, layout]);

  if (isLoading) return <LoadingScreen />;
  if (ownerLocked) return <PageOffline />;

  const handleWhatsappClick = () => {
    if (businessId && !isPreview) {
      if (shouldCountOnce(`pp_whatsapp_clicked_${businessId}`)) trackWhatsappClick(businessId);
    }
  };

  const pageUrl = typeof window !== 'undefined' ? window.location.href.split('#')[0] : `${SITE_URL}/pp/${encodeURIComponent(slug)}`;
  const handleShare = async () => {
    const title = `${companyName || 'Avaliações'} — avaliações de clientes`;
    try {
      if (typeof navigator !== 'undefined' && (navigator as any).share) {
        await (navigator as any).share({ title, text: `Veja o que os clientes dizem sobre ${companyName || 'esta empresa'}`, url: pageUrl });
        return;
      }
      await navigator.clipboard.writeText(pageUrl);
      setShared(true);
      setTimeout(() => setShared(false), 2200);
    } catch { /* usuário cancelou o compartilhamento */ }
  };
  const decodedSlug = decodeURIComponent(slug).toLowerCase().trim();
  const hasWhatsapp = whatsappEnabled && !!whatsappNumber;
  const showReviewInvite = ppData?.reviewInviteEnabled !== false;
  const whatsappCtaHref = whatsappNumber ? whatsappLink(whatsappNumber.replace(/\D/g, ''), `Olá! Vi as avaliações de ${companyName || 'vocês'} e gostaria de saber mais.`) : '#';
  const WhatsappCta = ({ className }: { className?: string }) => (
    <a href={whatsappCtaHref} target="_blank" rel="noopener noreferrer" onClick={handleWhatsappClick}
      className={cn("inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-7 h-12 text-sm font-black text-white shadow-lg shadow-[#25D366]/30 hover:scale-105 active:scale-95 transition-all", className)}>
      <MessageCircle className="w-5 h-5" /> Falar no WhatsApp
    </a>
  );

  return (
    <div
      className="min-h-screen bg-background font-body flex flex-col relative overflow-x-hidden text-foreground"
      onClickCapture={isPreview ? (e) => { if ((e.target as HTMLElement).closest('a')) e.preventDefault(); } : undefined}
    >
      <style dangerouslySetInnerHTML={{ __html: '.pp-acc{color:var(--acc-l)}.dark .pp-acc{color:var(--acc-d)}' }} />
      {!isStandalone && !isPreview && (
        <nav className="h-16 border-b flex items-center px-6 justify-between bg-background/95 backdrop-blur-md sticky top-0 z-[60] shadow-sm">
          <div className="flex items-center gap-2">
             {fromApp && (
               <Button variant="ghost" size="sm" onClick={goBack} className="-ml-3 text-xs font-bold gap-1.5" aria-label="Voltar para a tela anterior">
                 <ArrowLeft className="w-4 h-4" /> Voltar
               </Button>
             )}
             {companyName && <span className="text-sm font-black tracking-tight truncate max-w-[55vw]">{companyName}</span>}
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <Button variant="ghost" size="sm" onClick={handleShare} className="text-xs font-bold gap-2" aria-label="Compartilhar esta página">
              {shared ? <Check className="w-4 h-4 text-green-500" /> : <Share2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{shared ? 'Link copiado' : 'Compartilhar'}</span>
            </Button>
            <ThemeToggle />
            {user ? (
              <Link href="/dash">
                <Button variant="ghost" size="sm" className="text-xs font-bold uppercase gap-2">
                  <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
                </Button>
              </Link>
            ) : null}
          </div>
        </nav>
      )}

      <div className="flex-1 flex flex-col">
        {!businessId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-muted-foreground">
            <Globe className="w-12 h-12 mb-4" />
            <h2 className="text-xl font-bold uppercase tracking-widest">Página não localizada</h2>
            <p className="mt-3 text-sm font-medium text-center max-w-xs">Confira se o endereço está correto ou conheça o Proova AI.</p>
            <Link href="/" className="mt-6 inline-flex items-center rounded-full border px-6 h-11 text-sm font-bold opacity-100 hover:bg-muted transition-colors">Conhecer o Proova AI</Link>
          </div>
        ) : (
          <div className="w-full max-w-full mx-auto flex-1 flex flex-col">
            <header className="px-6 text-center py-12 sm:py-20 space-y-6 sm:space-y-8">
              {logoUrl && (
                <Reveal motion={studio.motion} className="flex justify-center">
                  <div className="w-20 h-20 sm:w-28 sm:h-28 relative overflow-hidden rounded-[2.5rem] shadow-xl border-4 border-background bg-background">
                    {isVideoLogo ? (
                       <video src={logoUrl} className="w-full h-full object-cover" autoPlay loop muted playsInline preload="metadata" />
                    ) : (
                       <Image src={logoUrl} width={112} height={112} unoptimized loading="eager" fetchPriority="high" className="w-full h-full object-cover" alt={`Logo de ${companyName || 'empresa'}`} />
                    )}
                  </div>
                </Reveal>
              )}
              <Reveal motion={studio.motion} delay={100} className="space-y-4">
                <h1 className="text-3xl sm:text-6xl font-black tracking-tighter leading-[1.08] max-w-4xl mx-auto" dangerouslySetInnerHTML={{ __html: sanitizeHtml(heroTitle) }} />
                {heroSubtitle && (
                  <div className="text-muted-foreground text-base sm:text-xl max-w-2xl mx-auto font-medium leading-relaxed italic" dangerouslySetInnerHTML={{ __html: sanitizeHtml(heroSubtitle) }} />
                )}
              </Reveal>
              {studio.showRating && (
                <Reveal motion={studio.motion} delay={200}><RatingSummary proova={proovaRating} google={googleRating} themeColor={themeColor} /></Reveal>
              )}
              {hasWhatsapp && (
                <Reveal motion={studio.motion} delay={300} className="flex justify-center"><WhatsappCta /></Reveal>
              )}
            </header>

            <div className="w-full">
              {customSections.map((section: any) => (
                <section key={section.id} className={cn("py-14 sm:py-20 px-6 text-center", section.variant === 'accent' ? "text-white" : (section.variant === 'dark' ? "bg-black text-white" : "bg-muted/5"))} style={{ backgroundColor: section.variant === 'accent' ? themeColor : undefined }}>
                  <Reveal motion={studio.motion} className="max-w-4xl mx-auto space-y-8">
                    <h2 className="text-3xl sm:text-5xl font-black tracking-tight">{section.title}</h2>
                    {section.subtitle && (
                       <div className="text-base sm:text-xl leading-relaxed opacity-90 font-bold" dangerouslySetInnerHTML={{ __html: sanitizeHtml(section.subtitle) }} />
                    )}
                    <p className="text-base sm:text-xl leading-relaxed opacity-90 font-medium">{section.content}</p>
                    {section.buttonText && (
                      <div className="pt-8">
                        <a href={safeUrl(section.buttonUrl)} className="inline-block" target="_blank" rel="noopener noreferrer">
                          <Button size="lg" className={cn("h-16 px-10 rounded-2xl text-lg font-black gap-2 shadow-2xl transition-all hover:scale-105 active:scale-95", section.variant === 'accent' ? "bg-white text-black hover:bg-white/90" : "")} style={{ backgroundColor: section.variant !== 'accent' ? themeColor : undefined }}>
                            {section.buttonText} <ArrowRight className="w-5 h-5" />
                          </Button>
                        </a>
                      </div>
                    )}
                  </Reveal>
                </section>
              ))}
            </div>

            <div className="flex flex-col w-full">
            <main style={{ order: studio.order.indexOf('testimonials') }} className="px-4 sm:px-6 pb-20 sm:pb-28 max-w-[1600px] mx-auto w-full pt-6 sm:pt-10 space-y-8 sm:space-y-12">
              <Reveal motion={studio.motion} className="text-center space-y-2">
                {testimonialsTitle && (
                  <h2 className="pp-acc text-2xl sm:text-4xl font-black font-headline uppercase tracking-tight" style={accentVars(themeColor)}>{testimonialsTitle}</h2>
                )}
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Depoimentos selecionados pela empresa.</p>
              </Reveal>

              <div
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onTouchStart={() => { setPaused(true); if (touchTimer.current) clearTimeout(touchTimer.current); touchTimer.current = setTimeout(() => setPaused(false), 10000); }}
                className={cn(
                "w-full", 
                (layout === 'popup' || layout === 'carousel') ? "max-w-md mx-auto" : (
                   layout === 'mural' 
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8" 
                    : "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-6 sm:gap-8"
                )
              )}>
                {layout === 'carousel' ? (
                  <Carousel setApi={setApi} opts={{ loop: true }} className="w-full">
                    <CarouselContent>
                      {filteredTestimonials.map((t, i) => (
                        <CarouselItem key={t.id} className="p-4">
                           <TestimonialCard t={t} index={i} layout={layout} muralIndex={muralIndex} isAnimating={isAnimating} themeColor={themeColor} secondaryColor={secondaryColor} />
                        </CarouselItem>
                      ))}
                    </CarouselContent>
                  </Carousel>
                ) : (
                  visibleDisplayPool.map((t, i) => (
                    <div key={`${t.id}-${muralIndex}-${i}`} className={cn("flex justify-center", layout === 'grid' && "break-inside-avoid mb-6 sm:mb-8")}>
                      <TestimonialCard t={t} index={i} layout={layout} muralIndex={muralIndex} isAnimating={isAnimating} themeColor={themeColor} secondaryColor={secondaryColor} />
                    </div>
                  ))
                )}
              </div>
            </main>

            {studio.order.filter(id => id !== 'testimonials').map(id => (
              <div key={id} style={{ order: studio.order.indexOf(id) }}>
                <Reveal motion={studio.motion}><PPBlock id={id} studio={studio} themeColor={themeColor} /></Reveal>
              </div>
            ))}
            </div>

            {showReviewInvite && (
            <section className="px-6 py-14 sm:py-20 text-center border-t bg-muted/5">
              <Reveal motion={studio.motion} className="max-w-2xl mx-auto space-y-6">
                <h2 className="text-2xl sm:text-4xl font-black tracking-tight">Já foi atendido por {companyName || 'nós'}?</h2>
                <p className="text-muted-foreground text-base sm:text-lg font-medium">Conte como foi. Leva menos de 1 minuto e ajuda outras pessoas a escolher.</p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <Link href={`/c/${encodeURIComponent(decodedSlug)}`} className="inline-flex items-center justify-center gap-2 rounded-full px-7 h-12 text-sm font-black shadow-lg hover:scale-105 active:scale-95 transition-all" style={{ backgroundColor: themeColor, color: textOn(themeColor) }}>
                    <PenLine className="w-4 h-4" /> Deixar minha avaliação
                  </Link>
                  {hasWhatsapp && <WhatsappCta />}
                </div>
              </Reveal>
            </section>
            )}

            <footer className="mt-auto px-6 py-14 sm:py-20 text-center space-y-10 border-t bg-muted/5">
              {externalSiteUrl && (
                <a href={safeUrl(externalSiteUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 px-12 py-6 rounded-full text-[14px] font-black shadow-2xl hover:scale-105 active:scale-95 transition-all" style={{ backgroundColor: themeColor, color: textOn(themeColor) }}>
                  {externalSiteButtonText} <Globe className="w-5 h-5" />
                </a>
              )}
              <div className="flex flex-col items-center gap-2 text-foreground/60">
                <p className="text-xs font-semibold tracking-wide flex items-center justify-center gap-1"><span>©</span> {footerText}</p>
                {showProovaBranding && (
                  <div className="flex items-center justify-center gap-1.5 mt-4">
                    <a href={`${SITE_URL}/?utm_source=pp&utm_medium=powered_by&utm_campaign=${encodeURIComponent(decodedSlug).slice(0, 40)}`} target="_blank" rel="noopener" className="text-[11px] font-black uppercase tracking-[0.25em] hover:text-foreground underline-offset-4 hover:underline">
                      Powered by Proova AI
                    </a>
                    <span className="hidden sm:inline text-[11px]">· Crie sua página de provas sociais</span>
                  </div>
                )}
              </div>
            </footer>
          </div>
        )}
      </div>

      {whatsappEnabled && whatsappNumber && (
        <a 
          href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}`} 
          target="_blank" 
          rel="noopener noreferrer" 
          onClick={handleWhatsappClick}
          className="fixed bottom-4 right-4 z-[100] bg-[#25D366] text-white p-2.5 rounded-full shadow-md shadow-black/20 opacity-90 hover:opacity-100 active:scale-95 transition-all flex items-center justify-center"
          title="Fale conosco via WhatsApp" aria-label="Fale conosco via WhatsApp"
        >
          <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.348-.883-.788-1.48-1.76-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.067 2.877 1.215 3.076.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.187-1.622c1.736.946 3.7 1.444 5.703 1.445h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
        </a>
      )}
    </div>
  );
}
