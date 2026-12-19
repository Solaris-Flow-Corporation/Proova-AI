'use client';

import { GoogleButton } from "@/components/google-button";
import { useEffect, useState, useRef, forwardRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Image from "next/image";
import Link from "next/link";
import { 
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Star, 
  Zap, 
  Loader2, 
  ArrowRight, 
  MapPin, 
  Scale, 
  Lock,
  Globe,
  TrendingUp,
  ShieldCheck,
  MousePointerClick,
  Users,
  MessageCircle,
  Menu,
  X,
  MessageSquareQuote,
  Check,
  Target,
  Building2,
  Rocket,
  Shield,
  ChevronDown,
  Gem,
  Sparkles,
  Stethoscope,
  HeartPulse,
  AlertTriangle,
  Bot,
  BrainCircuit,
  Layout,
  LayoutGrid,
  Play,
  Pause
} from "lucide-react";
import { 
  Sheet as SheetUI, 
  SheetContent as SheetContentUI, 
  SheetTrigger as SheetTriggerUI, 
  SheetClose as SheetCloseUI, 
  SheetHeader as SheetHeaderUI, 
  SheetTitle as SheetTitleUI, 
  SheetDescription as SheetDescriptionUI 
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { useUser } from "@/firebase";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { LoadingScreen } from "@/components/loading-screen";
import { Reveal, ScrollProgress, TiltCard } from "@/components/landing-fx";
import { FactsStrip, HonestySection, RatingSimulator, SegmentsSection } from "@/components/landing-demo";
import { DemoStart } from "@/components/demo-start";
import { useContext } from 'react';
import { Campaign, FounderBanner, OfferPrice, promotional, selection, rememberPlan, chosenRoute, useCampaign } from '@/components/founders';
import { PLAN_PRICE } from "@/lib/pp-plans";
import { OperatorLine } from '@/components/operator-line';

// --- SUB-COMPONENTS ---

const Navigation = ({ isScrolled, isMenuOpen, setIsMenuOpen, scrollToSection }: any) => {
  return (
    <header className={cn(
      "px-4 lg:px-8 h-20 flex items-center justify-between fixed top-0 w-full z-[100] transition-all duration-300",
      isMenuOpen
        ? "bg-background/95 backdrop-blur-md border-b shadow-sm"
        : isScrolled
          ? "bg-background/90 backdrop-blur-xl border-b border-border/60"
          : "bg-transparent border-b-transparent"
    )}>
      <nav className="flex items-center w-full justify-between max-w-7xl mx-auto">
        <div className="flex items-center">
          <Link href="/" className="flex items-center group -ml-2 md:-ml-4">
            <div className="relative w-[200px] h-[66px] md:w-[320px] md:h-[106px] transition-transform group-hover:scale-105">
              <Image 
                src="/logo-proovaai-whitemode.png" 
                alt="Logo Proova Light" 
                fill 
                className="dark:hidden object-contain object-left" 
                priority 
              />
              <Image 
                src="/logo-proovaai-darkmode.png" 
                alt="Logo Proova Dark" 
                fill 
                className="hidden dark:block object-contain object-left" 
                priority 
              />
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 md:gap-6">
          <ThemeToggle className="border-none bg-transparent shadow-none hover:bg-transparent" />
          
          <div className="hidden sm:flex items-center gap-6">
            <Link href="/login" className="text-[10px] font-black uppercase tracking-widest hover:text-primary transition-colors">Acesso Membro</Link>
            <GoogleButton cta="nav" label="Entrar com Google" className="font-black uppercase tracking-widest shadow-lg px-4 h-9 text-[9px] rounded-xl gap-2 bg-white text-zinc-900 border border-zinc-300 hover:bg-zinc-100" />
          </div>

          <div className="sm:hidden">
            <SheetUI open={isMenuOpen} onOpenChange={setIsMenuOpen}>
              <SheetTriggerUI asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-primary/5 transition-all">
                  {isMenuOpen ? (
                    <X className="w-5 h-5 text-primary rotate-12 transition-transform duration-300" />
                  ) : (
                    <Menu className="w-5 h-5 text-primary transition-transform duration-300" />
                  )}
                </Button>
              </SheetTriggerUI>
              <SheetContentUI 
                side="right" 
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="fixed inset-0 top-20 h-[calc(100vh-5rem)] w-screen p-0 border-none bg-background z-[90] translate-x-0 translate-y-0 left-0 [&>button]:hidden"
              >
                <SheetHeaderUI className="sr-only">
                  <SheetTitleUI>Menu de Navegação</SheetTitleUI>
                  <SheetDescriptionUI>Acesse as seções principais da plataforma Proova.</SheetDescriptionUI>
                </SheetHeaderUI>
                <div className="flex flex-col h-full bg-background">
                  <div className="p-4 flex items-center justify-between shrink-0">
                    <span className="text-[8px] font-black uppercase tracking-[0.3em] text-primary/60">Gestão de Reputação</span>
                  </div>
                  <div className="flex-1 p-4 space-y-1 overflow-y-auto">
                    {[
                      { id: 'como-funciona', label: 'Como funciona', icon: Play },
                      { id: 'simulador', label: 'Teste na prática', icon: MousePointerClick },
                      { id: 'avaliacao-honesta', label: 'Avaliação honesta', icon: ShieldCheck },
                      { id: 'valor-reputacao', label: 'Reputação Local', icon: TrendingUp },
                      { id: 'metodologia', label: 'Gestão via IA', icon: Bot },
                      { id: 'planos', label: 'Planos SaaS', icon: Gem },
                    ].map((item) => (
                      <SheetCloseUI asChild key={item.id}>
                        <button 
                          onClick={() => scrollToSection(item.id)}
                          className="w-full flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest hover:text-primary transition-colors py-3.5 text-left"
                        >
                          <div className="p-2 rounded-lg bg-primary/5 text-primary">
                            <item.icon className="w-4 h-4" />
                          </div>
                          <span className="flex items-center gap-1">
                            <span className="text-primary font-black opacity-40">#</span>
                            {item.label}
                          </span>
                        </button>
                      </SheetCloseUI>
                    ))}
                    
                    <div className="pt-8 space-y-6">
                      <div className="grid grid-cols-2 gap-2 pt-4 border-t border-border/10">
                        {[
                          { href: '/pricing', label: 'Planos' },
                          { href: '/login', label: 'Login' },
                          { href: '/terms', label: 'Termos de Uso' },
                          { href: '/privacy', label: 'Política de Privacidade' },
                        ].map((link) => (
                          <Link 
                            key={link.href}
                            href={link.href}
                            onClick={() => setIsMenuOpen(false)}
                            className="text-[8px] font-black uppercase tracking-[0.2em] text-muted-foreground hover:text-primary transition-colors py-2 px-1"
                          >
                            {link.label}
                          </Link>
                        ))}
                      </div>

                      <div className="space-y-3">
                        <Link href="/login" className="block" onClick={() => setIsMenuOpen(false)}>
                          <Button variant="outline" className="w-full h-11 rounded-xl font-black uppercase tracking-widest text-[8px]">Acessar Dashboard</Button>
                        </Link>
                        <GoogleButton cta="menu-mobile" label="Continuar com Google" className="w-full h-12 rounded-xl font-black uppercase tracking-widest text-[9px] shadow-2xl gap-3 bg-white text-zinc-900 border border-zinc-300 hover:bg-zinc-100" />
                      </div>
                    </div>
                  </div>
                </div>
              </SheetContentUI>
            </SheetUI>
          </div>
        </div>
      </nav>
    </header>
  );
};

const HeroSection = ({ isVisible, scrollToSection }: { isVisible: boolean; scrollToSection: (id: string) => void }) => {
  const campaign = useContext(Campaign);
  return (
    <section className="relative isolate w-full border-b border-border/60 bg-background">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_45%,hsl(var(--primary)/0.14),transparent_55%)]" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-9 px-5 py-9 sm:px-8 sm:py-14 lg:grid-cols-2 lg:gap-10 lg:py-20">
        <div className="mx-auto min-w-0 w-full max-w-xl text-center lg:text-left space-y-5">
          <header>
            <div className={cn(
              "inline-flex items-center gap-2 text-orange-900 dark:text-orange-200 px-3 py-2 text-[11px] sm:text-xs font-bold transition-all duration-500 bg-primary/10 rounded-full border border-primary/25 mb-5",
              isVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4"
            )}>
              <Sparkles aria-hidden="true" className="w-4 h-4 shrink-0" />
              {campaign.available ? 'Lançamento · Seja um dos 100 usuários fundadores' : 'Proova AI · Avaliações para negócios locais'}
            </div>

            <h1 className={cn(
              "text-[clamp(2rem,8.5vw,3.5rem)] lg:text-[clamp(2.7rem,4.25vw,3.5rem)] font-extrabold tracking-tight font-headline leading-[1.06] text-balance transition-all duration-500",
              isVisible ? "animate-in fade-in slide-in-from-left-20 opacity-100" : "opacity-0"
            )}>
              Recebeu um elogio?{" "}
              <span className="block text-orange-700 dark:text-orange-400">Leve essa recomendação ao próximo cliente.</span>
            </h1>
          </header>

          <p className={cn(
            "text-muted-foreground text-[15px] sm:text-base font-medium leading-relaxed transition-all duration-500",
            isVisible ? "animate-in fade-in slide-in-from-right-20 opacity-100" : "opacity-0"
          )}>
            Peça uma avaliação por WhatsApp ou QR Code. Reúna depoimentos autorizados em uma página que você pode enviar com o orçamento. Veja críticas no seu painel privado e prepare respostas com IA.
          </p>

          <div className={cn(
            "flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1 transition-all duration-500",
            isVisible ? "animate-in fade-in slide-in-from-bottom-5 opacity-100" : "opacity-0"
          )}>
            <Button type="button" onClick={() => scrollToSection('planos')} className="w-full sm:w-auto min-h-12 h-auto py-3 px-3 whitespace-normal rounded-xl text-xs sm:text-sm bg-orange-700 hover:bg-orange-800 text-white shadow-lg shadow-orange-900/10 font-bold gap-2">
              Ver planos a partir de {campaign.available ? promotional.starter : PLAN_PRICE.starter}/mês
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
            <DemoStart className="w-full sm:w-auto h-12 px-4 rounded-xl border-foreground/20 font-bold gap-2" label="Testar demo grátis de 5 min" />
          </div>

          <p className="flex items-center justify-center lg:justify-start gap-2 text-xs sm:text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" className="w-4 h-4 shrink-0 text-primary" />
            Garantia de 7 dias com reembolso integral
          </p>
          <div className="flex flex-wrap justify-center lg:justify-start border-t border-border/70 pt-4 items-center gap-x-6 gap-y-3 text-sm">
            <button type="button" onClick={() => scrollToSection('como-funciona')} className="inline-flex items-center gap-2 hover:underline">
              <Play className="w-4 h-4" aria-hidden="true" /> Ver vídeo de 1 minuto
            </button>
            <Link href="/signup" data-cta="hero-email" className="underline hover:text-primary">Criar conta com e-mail</Link>
          </div>
        </div>
        <div className="relative mx-auto w-full min-w-0 max-w-2xl">
          <div aria-hidden="true" className="absolute inset-0 rounded-[2rem] bg-gradient-to-tr from-orange-700 via-orange-500 to-amber-300" />
          <div className="relative px-3 py-6 sm:px-6 sm:py-12 lg:py-16">
            <HowItWorksVideo />
          </div>
        </div>
      </div>
    </section>
  );
};

const HowItWorksVideo = () => {
  const boxRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isFull, setIsFull] = useState(false);

  // Pausa quando sai da tela (o vídeo tem áudio e não toca sozinho).
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting && !document.fullscreenElement) v.pause(); }, { threshold: 0.1 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) { setStarted(true); v.play().catch(() => {}); } else v.pause();
  };

  const toggleMute = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const toggleFullscreen = () => {
    const box = boxRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    const v = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!box || !v) return;
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone: só o player nativo do vídeo vai a tela cheia
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const v = ref.current;
    if (!v || !v.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    v.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * v.duration;
  };

  return (
    <section id="como-funciona" className="w-full scroll-mt-24">
      <Reveal className="rounded-2xl bg-zinc-950 p-1.5 sm:p-2 shadow-2xl shadow-orange-950/40">
        <div
          ref={boxRef}
          className={`group relative overflow-hidden border bg-zinc-950 shadow-2xl shadow-primary/10 ring-1 ring-primary/10 ${isFull ? 'flex items-center justify-center rounded-none border-0' : 'rounded-xl'}`}
        >
          <video
            ref={ref}
            className={isFull ? 'w-full h-full max-h-screen object-contain block' : 'w-full aspect-video block'}
            src="/video/como-funciona-v2.mp4"
            poster="/video/como-funciona-v2-poster.webp"
            playsInline
            preload="metadata"
            onClick={toggle}
            aria-label="Vídeo mostrando como o Proova AI funciona em 5 passos"
            onPlay={() => { setPlaying(true); setStarted(true); }}
            onPause={() => setPlaying(false)}
            onEnded={() => { setPlaying(false); setStarted(false); }}
            onTimeUpdate={(e) => { const v = e.currentTarget; setProgress(v.duration ? v.currentTime / v.duration : 0); }}
          />

          {!playing && (
            <button
              type="button"
              onClick={toggle}
              aria-label={started ? 'Continuar vídeo' : 'Reproduzir vídeo'}
              className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors"
            >
              <span className="h-14 w-14 md:h-24 md:w-24 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-2xl shadow-primary/40 ring-4 md:ring-8 ring-white/15 transition-transform duration-300 group-hover:scale-110">
                <Play className="w-5 h-5 md:w-10 md:h-10 fill-current ml-0.5 md:ml-1" />
              </span>
            </button>
          )}

          {(started || playing) && (
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-3 py-2.5 bg-gradient-to-t from-black/80 to-transparent text-white">
              <button type="button" onClick={toggle} aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'} className="h-9 w-9 shrink-0 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 transition-colors">
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
              <div role="progressbar" aria-label="Progresso do vídeo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} onClick={seek} className="flex-1 h-5 flex items-center cursor-pointer">
                <div className="w-full h-1.5 rounded-full bg-white/25 overflow-hidden"><div className="h-full bg-primary" style={{ width: `${progress * 100}%` }} /></div>
              </div>
              <button type="button" onClick={toggleMute} aria-label={muted ? 'Ativar som' : 'Silenciar'} className="h-9 w-9 shrink-0 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 transition-colors">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button type="button" onClick={toggleFullscreen} aria-label={isFull ? 'Sair da tela cheia' : 'Tela cheia'} className="h-9 w-9 shrink-0 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 transition-colors">
                {isFull ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          )}
        </div>
        <p className="px-2 pt-3 pb-2 text-center text-xs text-zinc-100 font-medium">Veja o fluxo completo em 1 minuto: do link de coleta à resposta com IA.</p>
      </Reveal>
    </section>
  );
};

const AgitationSection = forwardRef<HTMLElement, { isVisible: boolean }>(({ isVisible }, ref) => {
  return (
    <section id="valor-reputacao" ref={ref} className="w-full py-24 bg-muted/30 dark:bg-[hsl(220_8%_7%)] text-foreground dark:text-white overflow-hidden relative border-y border-border/50 dark:border-zinc-900/30 min-h-[400px]">
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/50 to-transparent opacity-50" />
      
      <div className="container px-4 mx-auto text-center space-y-16">
        <header className={cn(
          "space-y-4 transition-all duration-1000",
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10"
        )}>
          <h2 className="text-3xl md:text-4xl font-extrabold font-headline tracking-tight leading-tight">
            Depois do atendimento, <span className="text-orange-700 dark:text-orange-400 italic pr-1">a conversa continua.</span>
          </h2>
          <p className="max-w-2xl mx-auto text-muted-foreground dark:text-zinc-400 text-sm md:text-base font-medium">Um elogio pode ajudar na próxima venda. Uma crítica pode mostrar onde sua equipe precisa agir. Veja como aproveitar cada resposta.</p>
        </header>

        <div className="grid gap-6 lg:gap-8 lg:grid-cols-3">
          {[
            {
              icon: Star,
              title: "O elogio ficou no WhatsApp?",
              desc: "Envie o link do Proova na mesma conversa. Peça ao cliente que conte o que fez diferença e autorize o uso do depoimento.",
              color: "text-primary"
            },
            {
              icon: Shield,
              title: "Um cliente saiu insatisfeito?",
              desc: "Leia o relato no Inbox privado. Se o cliente deixou o contato, use a mensagem sugerida como ponto de partida para oferecer uma solução.",
              color: "text-primary"
            },
            {
              icon: Bot,
              title: "Faltou tempo para responder no Google?",
              desc: "No plano completo, o Proova busca novas avaliações do Google. A IA prepara um rascunho que você pode ajustar, copiar e publicar.",
              color: "text-primary"
            }
          ].map((item, idx) => (
            <TiltCard key={idx} className="rounded-3xl"><article className={cn(
              "space-y-4 rounded-3xl border border-transparent hover:border-primary/30 bg-background/40 dark:bg-zinc-900/40 py-8 transition-all duration-1000",
              isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10"
            )} style={{ transitionDelay: `${(idx + 1) * 200}ms` }}>
              <div className="flex justify-center">
                <div className="p-4 rounded-2xl bg-primary/5 text-primary transition-transform duration-300 group-hover/tilt:scale-110 group-hover/tilt:-rotate-3">
                  <item.icon className="w-10 h-10" />
                </div>
              </div>
              <h3 className="text-xl font-bold font-headline px-4">{item.title}</h3>
              <p className="text-muted-foreground dark:text-zinc-500 text-sm leading-relaxed font-medium px-6">{item.desc}</p>
            </article></TiltCard>
          ))}
        </div>
      </div>
    </section>
  );
});
AgitationSection.displayName = "AgitationSection";

const PillarsSection = forwardRef<HTMLElement, { isVisible: boolean }>(({ isVisible }, ref) => {
  return (
    <section id="metodologia" ref={ref} className="w-full py-20 md:py-24 bg-background border-y overflow-hidden">
      <div className="max-w-6xl px-5 mx-auto grid lg:grid-cols-[2fr_3fr] lg:gap-16 items-start">
        <header className={cn(
          "text-center lg:text-left space-y-4 mb-14 transition-all duration-1000",
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10"
        )}>
          <h2 className="text-3xl md:text-4xl font-extrabold font-headline tracking-tight">
            Do primeiro pedido <span className="text-orange-700 dark:text-orange-400 italic pr-2">à primeira resposta.</span>
          </h2>
        </header>
        
        <div className="max-w-4xl mx-auto relative px-0">
          <div className="relative space-y-9">
            <div aria-hidden className="absolute left-[21px] md:left-[26px] top-6 bottom-6 w-px bg-border" />
            <div aria-hidden className={cn("absolute left-[21px] md:left-[26px] top-6 bottom-6 w-px origin-top bg-gradient-to-b from-primary to-primary/0 transition-transform duration-[1800ms] ease-out", isVisible ? "scale-y-100" : "scale-y-0")} />
            {[
              { number: '01', title: 'Compartilhe seu link ou QR Code', desc: 'Cadastre sua empresa e envie o link pelo WhatsApp. Experimente uma pergunta simples como “O que funcionou bem e o que podemos melhorar?”' },
              { number: '02', title: 'Leia o que cada cliente escreveu', desc: 'O cliente avalia pelo navegador, sem criar conta. Notas de 1 a 3 estrelas vão para o Inbox privado. Todas entram na média do painel.' },
              { number: '03', title: 'Responda com a sua voz', desc: 'Peça uma sugestão à IA, confira os detalhes e ajuste o tom. No Google, a publicação da resposta fica com você.' }
            ].map((step, idx) => (
              <div key={idx} className={cn(
                "flex items-start gap-4 md:gap-7 relative transition-all duration-1000", 
                isVisible ? "opacity-100 translate-x-0" : "opacity-0 translate-x-10"
              )} style={{ transitionDelay: `${idx * 200}ms` }}>
                <div className="flex flex-col items-center shrink-0 w-11 md:w-[52px]">
                  <div className="relative z-10 flex h-11 w-11 md:h-[52px] md:w-[52px] items-center justify-center rounded-full border-2 border-primary/30 bg-background text-sm md:text-lg font-black font-headline text-primary shadow-lg shadow-primary/10 transition-transform duration-300 hover:scale-110">
                    {step.number}
                  </div>
                </div>
                <article className="space-y-3 md:space-y-4 pt-1 md:pt-2 flex-1">
                  <h3 className="text-lg md:text-2xl font-bold font-headline tracking-tight">
                    {step.title}
                  </h3>
                  <p className="text-muted-foreground text-sm md:text-base leading-relaxed font-medium max-w-2xl">
                    {step.desc}
                  </p>
                </article>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
});
PillarsSection.displayName = "PillarsSection";

const VersatilitySection = forwardRef<HTMLElement, { isVisible: boolean }>(({ isVisible }, ref) => {
  const items = [
    { icon: Bot, title: 'Dê contexto à resposta', desc: 'Revise o rascunho da IA e inclua um detalhe do atendimento que o cliente mencionou.' },
    { icon: LayoutGrid, title: 'Mostre como você atende', desc: 'Inclua uma apresentação da empresa e os horários de atendimento na página.' },
    { icon: Star, title: 'Facilite o próximo contato', desc: 'Quem acabou de ler os depoimentos pode abrir uma conversa com você pelo botão do WhatsApp.' },
  ];
  return (
    <section id="setores" ref={ref} className="w-full py-20 md:py-24 bg-muted/20 border-b">
      <div className="container px-4 mx-auto max-w-5xl">
        <header className={cn("text-center space-y-3 mb-12 transition-all duration-700", isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6")}>
          <h2 className="text-3xl md:text-4xl font-extrabold font-headline leading-tight tracking-tight">
            Vai enviar um orçamento? <span className="text-orange-700 dark:text-orange-400 italic pr-2">Inclua os depoimentos.</span>
          </h2>
          <p className="max-w-2xl mx-auto text-sm md:text-base text-muted-foreground font-medium">
            Escolha relatos que respondam às dúvidas mais comuns sobre prazo, atendimento ou qualidade. Compartilhe a mesma página na bio do Instagram e no seu site.
          </p>
        </header>
        <div className="grid gap-4 md:grid-cols-3">
          {items.map((item, idx) => (
            <TiltCard key={idx} className="rounded-2xl h-full"><article className={cn("h-full rounded-2xl border bg-card p-6 space-y-3 transition-all duration-700 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5", isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6")} style={{ transitionDelay: `${idx * 120}ms` }}>
              <div className="inline-flex p-2.5 rounded-xl bg-primary/10 text-primary transition-transform duration-300 group-hover/tilt:scale-110 group-hover/tilt:-rotate-3"><item.icon className="w-5 h-5" /></div>
              <h3 className="font-bold text-base font-headline">{item.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{item.desc}</p>
            </article></TiltCard>
          ))}
        </div>
      </div>
    </section>
  );
});
VersatilitySection.displayName = "VersatilitySection";

const PricingSection = forwardRef<HTMLElement, { isVisible: boolean }>(({ isVisible }, ref) => {
  const campaign = useContext(Campaign);
  const prices = campaign.available ? promotional : PLAN_PRICE;
  const plans = [
    {
      id: 'starter',
      name: "Starter",
      price: prices.starter,
      period: "/mês",
      description: "Para uma empresa que quer começar a coletar avaliações.",
      highlight: false,
      benefits: [
        "Respostas por IA (até 10 por mês)",
        "Inbox privado com alertas por e-mail",
        "Sugestões de mensagem para WhatsApp",
        "Link de coleta e QR Code de balcão",
        "Página com até 10 depoimentos, horários e botão de WhatsApp",
      ],
    },
    {
      id: 'monthly',
      name: "Proova AI mensal",
      price: prices.monthly,
      period: "/mês",
      description: "Para acompanhar avaliações do Google e gerenciar até 5 empresas.",
      highlight: true,
      benefits: [
        "Até 1.000 respostas por IA por mês",
        "Busca automática das avaliações do Google",
        "Resposta automática a depoimentos no Proova",
        "Métricas e relatório semanal",
        "Inbox privado com alerta por e-mail e push",
        "Coleta de depoimento em vídeo",
        "Página pública completa e sem a marca Proova",
        "Até 5 empresas e suporte prioritário",
      ],
    },
    {
      id: 'yearly',
      name: "Proova AI anual",
      price: prices.yearly,
      period: "/ano",
      description: campaign.available ? "Equivale a R$ 41,58/mês, com cobrança anual." : "Os recursos do plano completo por cerca de R$ 75,00 ao mês, em cobrança anual.",
      highlight: false,
      benefits: [
        "Tudo do plano mensal",
        "Cobrança recorrente anual",
        campaign.available ? "Economia de R$ 99,80 em relação a 12 mensalidades" : "Economia de R$ 179,89 em relação a 12 mensalidades",
        "Preço travado por 12 meses",
      ],
    },
  ];

  return (
    <section id="planos" ref={ref} className="w-full py-20 md:py-24 bg-primary/5 border-b">
      <div className="container px-4 mx-auto max-w-6xl">
        <header className={cn("text-center space-y-3 mb-12 transition-all duration-700", isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6")}>
          <h2 className="text-3xl md:text-4xl font-extrabold font-headline tracking-tight">Qual plano combina com <span className="text-orange-700 dark:text-orange-400 italic pr-2">a sua rotina?</span></h2>
          <p className="text-sm md:text-base text-muted-foreground font-medium">Comece pelo Starter para reunir depoimentos. Se quiser buscar automaticamente novas avaliações do Google, escolha o Proova AI mensal ou anual.</p>
        </header>
        <FounderBanner state={campaign} />
        <div className="grid gap-6 lg:grid-cols-3 max-lg:max-w-lg max-w-6xl mx-auto items-stretch">
          {plans.map((plan, idx) => (
            <Reveal key={plan.id} delay={idx * 120} className="h-full"><TiltCard className="h-full rounded-2xl" max={2}><div style={{ transformStyle: "preserve-3d" }} className={cn("relative flex h-full flex-col rounded-3xl border p-6 xl:p-8 bg-background shadow-sm hover:shadow-lg transition-shadow", plan.highlight ? "border-primary ring-1 ring-primary" : "border-b-border")}>
              {plan.highlight && (
                <span style={{ transform: "translateZ(50px)" }} className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary-foreground">Plano completo</span>
              )}
              <h3 style={{ transform: "translateZ(26px)" }} className="text-lg font-bold font-headline">{plan.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground font-medium min-h-[2.5rem]">{plan.description}</p>
              {campaign.available && <OfferPrice plan={plan.id} />}
              <p style={{ transform: "translateZ(44px)" }} className="mt-4 flex items-baseline gap-1 drop-shadow-[0_8px_10px_rgb(0_0_0/0.15)]">
                <span className="text-4xl font-extrabold tracking-tight">{plan.price}</span>
                <span className="text-sm text-muted-foreground font-medium">{plan.period}</span>
              </p>
              <ul style={{ transform: "translateZ(14px)" }} className="mt-6 space-y-3 flex-1">
                {plan.benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3 text-sm font-medium">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
              <div style={{ transform: "translateZ(34px)" }} className="mt-8 block" onClickCapture={() => rememberPlan(selection[plan.id as keyof typeof selection], campaign.available)}>
                <GoogleButton cta={`plano-${plan.id}`} label={campaign.available ? 'Quero ser fundador' : 'Entrar com Google'} logo={campaign.available} variant={plan.highlight ? "default" : "outline"} className="w-full h-12 rounded-xl text-xs font-bold uppercase tracking-wide gap-2" />
                <Link className="block text-center text-xs underline mt-3" href="/signup">Criar conta com e-mail</Link>
              </div>
            </div></TiltCard></Reveal>
          ))}
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground font-medium">Entre pelo Google ou cadastre seu e-mail. Confirme o plano e use o mesmo e-mail no pagamento. Você tem 7 dias para pedir o reembolso integral.</p>
      </div>
    </section>
  );
});
PricingSection.displayName = "PricingSection";

const FAQ_ITEMS = [
  { q: "Posso experimentar antes de pagar?", a: "Sim. Use a demo gratuita de 5 minutos para explorar o painel com dados de exemplo. Para usar o Proova com sua empresa, escolha um plano pago." },
  { q: "O que significa ser um dos 100 usuários fundadores?", a: "Estamos lançando o Proova AI e queremos reunir os primeiros 100 assinantes. Quem entrar nessa fase pode enviar sugestões para contato@useproovaai.com.br. O preço promocional vale enquanto a mesma assinatura permanecer ativa. Cancelar ou mudar de plano encerra a condição. As vagas contam apenas após aprovação do pagamento." },
  { q: "Qual é a diferença entre o Starter e o plano completo?", a: "O Starter atende uma empresa e inclui até 10 respostas por IA ao mês. O completo atende até 5 empresas, inclui até 1.000 respostas por IA ao mês e busca novas avaliações do Google automaticamente." },
  { q: "Meu cliente precisa instalar um app?", a: "Não. Ele abre o link ou lê o QR Code, escolhe uma nota e escreve o comentário pelo navegador, sem criar conta no Proova." },
  { q: "Uma avaliação no Proova aparece automaticamente no Google?", a: "Não. Depois de enviar o depoimento, qualquer cliente pode escolher avaliar também no Google, independentemente da nota." },
  { q: "O que acontece com as críticas?", a: "Notas de 1 a 3 estrelas recebidas pelo link ficam no Inbox privado e contam na média do painel. Elas ficam fora da página pública do Proova. Isso não altera o que as pessoas publicam no Google." },
  { q: "Posso publicar qualquer depoimento?", a: "Publique apenas relatos autorizados. O Proova registra o aceite do cliente. Se sua profissão tem regras próprias de publicidade, consulte seu conselho antes de divulgar depoimentos." },
  { q: "A IA publica respostas no Google?", a: "Não. Você revisa, copia e publica o texto no Google. A resposta automática do plano completo se aplica aos depoimentos recebidos no Proova." },
  { q: "Preciso informar minha senha do Google?", a: "Não. Para localizar as avaliações públicas, indique a ficha da sua empresa no Google Maps." },
  { q: "Como recebo alertas de críticas?", a: "O Starter envia avisos por e-mail. O plano completo também oferece notificações no celular quando você as habilita." },
  { q: "Como funciona a garantia?", a: "Em até 7 dias corridos após a contratação, peça o reembolso integral em Configurações → Garantia de 7 dias ou pelo e-mail contato@useproovaai.com.br." },
  { q: "A IA responde avaliações antigas?", a: "A primeira busca do Google traz os últimos 30 dias e, depois, só as mais recentes. Nos depoimentos antigos você pode pedir uma sugestão de resposta no painel." },
  { q: "Posso cancelar quando quiser?", a: "Sim. A assinatura se renova a cada mês ou ano, conforme o plano. Cancele sem multa pela Cakto ou pelo e-mail contato@useproovaai.com.br. O acesso pago termina quando o cancelamento é processado." },
];

const FaqSection = ({active}: {active:boolean}) => (
  <section id="perguntas" className="w-full py-16 md:py-20 bg-muted/20">
    <div className="max-w-6xl mx-auto px-5 grid lg:grid-cols-[1fr_2fr] gap-8 items-start">
      <header className="text-center lg:text-left">
        <h2 className="text-2xl md:text-3xl font-extrabold font-headline tracking-tight">Perguntas <span className="text-orange-700 dark:text-orange-400 italic pr-1">frequentes</span></h2>
      </header>
      <div className="space-y-2">
        {FAQ_ITEMS.filter(item => active || !item.q.includes("fundadores")).map((item) => (
          <details key={item.q} className="group rounded-xl border bg-card px-4 py-3 transition-colors hover:border-primary/30 open:border-primary/40 open:shadow-md">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs md:text-sm font-bold">
              {item.q}
              <ChevronDown className="w-3.5 h-3.5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="pt-2 text-xs md:text-sm text-muted-foreground font-medium leading-relaxed group-open:animate-in group-open:fade-in group-open:slide-in-from-top-1 duration-300">{item.a}</p>
          </details>
        ))}
      </div>
    </div>
  </section>
);

const Footer = () => {
  return (
    <footer className="py-20 border-t bg-transparent dark:bg-background">
      <div className="container px-4 mx-auto flex flex-col items-center gap-12 text-center">
        <div className="relative w-[200px] h-[60px] opacity-40 grayscale">
           <Image src="/logo-proovaai-whitemode.png" alt="Logo Proova Footer Light" fill className="dark:hidden object-contain" />
           <Image src="/logo-proovaai-darkmode.png" alt="Logo Proova Footer Dark" fill className="hidden dark:block object-contain" />
        </div>
        <nav className="space-y-8">
          <div className="flex flex-wrap justify-center gap-8 md:gap-12">
            <Link href="/pricing" className="text-[10px] font-black uppercase tracking-widest hover:text-primary transition-colors">Planos SaaS</Link>
            <Link href="/login" className="text-[10px] font-black uppercase tracking-widest hover:text-primary transition-colors">Login Membro</Link>
            <Link href="/terms" className="text-[10px] font-black uppercase tracking-widest hover:text-primary transition-colors flex items-center gap-2"><Scale className="w-4 h-4" /> Termos de Uso</Link>
            <Link href="/privacy" className="text-[10px] font-black uppercase tracking-widest hover:text-primary transition-colors flex items-center gap-2"><Lock className="w-4 h-4" /> Política de Privacidade</Link>
          </div>
          <p className="text-[10px] text-muted-foreground font-black uppercase tracking-[0.3em] opacity-40">© 2026 PROOVA TECHNOLOGY - GESTÃO DE REPUTAÇÃO E IA</p>
          <OperatorLine />
        </nav>
      </div>
    </footer>
  );
};

export default function Home() {
  const { user, loading } = useUser();
  const {state} = useCampaign();
  const router = useRouter();

  const [isHeroVisible, setIsHeroVisible] = useState(false);
  const [isAgitationVisible, setIsAgitationVisible] = useState(false);
  const [isPillarsVisible, setIsPillarsVisible] = useState(false);
  const [isVersatilityVisible, setIsVersatilityVisible] = useState(false);
  const [isPricingVisible, setIsPricingVisible] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showSticky, setShowSticky] = useState(false);

  const agitationRef = useRef<HTMLElement>(null);
  const pillarsRef = useRef<HTMLElement>(null);
  const versatilityRef = useRef<HTMLElement>(null);
  const pricingRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Injeta o widget apenas na Landing Page com ciclo de vida controlado.
    // O widget de demonstração é de uma empresa: defina NEXT_PUBLIC_DEMO_WIDGET_PATH=<idDaEmpresa>/<idDoWidget> (sem ele, não aparece).
    const demoPath = process.env.NEXT_PUBLIC_DEMO_WIDGET_PATH;
    if (!demoPath) return;
    const iframe = document.createElement('iframe');
    iframe.id = 'proova-mural-widget';
    iframe.src = `https://www.useproovaai.com.br/widgetpublic/${demoPath}`;
    iframe.style.position = 'fixed';
    iframe.style.bottom = '20px';
    iframe.style.left = '20px';
    iframe.style.width = '300px';
    iframe.style.height = '130px';
    iframe.style.border = 'none';
    iframe.style.zIndex = '999999';
    // Discreto: menor, translúcido e sem capturar cliques/seleção de texto da página
    iframe.style.pointerEvents = 'none';
    iframe.style.opacity = '1';
    iframe.style.transform = 'scale(0.9)';
    iframe.style.transformOrigin = 'bottom left';
    if (window.innerWidth < 768) {
      // Celular: ainda mais discreto
      iframe.style.width = '300px';
      iframe.style.height = '130px';
      iframe.style.opacity = '1';
      iframe.style.transform = 'scale(0.9)';
      iframe.style.left = '8px';
    }
    iframe.setAttribute('allowtransparency', 'true');
    document.body.appendChild(iframe);

    // Cleanup: Remove o widget ao navegar para outra página
    return () => {
      const existingIframe = document.getElementById('proova-mural-widget');
      if (existingIframe) {
        existingIframe.remove();
      }
    };
  }, []);

  useEffect(() => {
    const f = document.getElementById('proova-mural-widget');
    if (f) f.style.bottom = window.innerWidth < 768 ? (showSticky ? '78px' : '12px') : '20px';
  }, [showSticky]);

  useEffect(() => {
    const handleScroll = () => { setIsScrolled(window.scrollY > 20); setShowSticky(window.scrollY > 650); };
    window.addEventListener("scroll", handleScroll);
    
    const fallbackTimer = setTimeout(() => {
      setIsHeroVisible(true);
      setIsAgitationVisible(true);
      setIsPillarsVisible(true);
      setIsVersatilityVisible(true);
      setIsPricingVisible(true);
    }, 1500);

    const observerOptions = { 
      threshold: 0.05,
      rootMargin: '0px 0px -50px 0px' 
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          if (id === 'valor-reputacao') setIsAgitationVisible(true);
          if (id === 'metodologia') setIsPillarsVisible(true);
          if (id === 'setores') setIsVersatilityVisible(true);
          if (id === 'planos') setIsPricingVisible(true);
        }
      });
    }, observerOptions);

    if (agitationRef.current) observer.observe(agitationRef.current);
    if (pillarsRef.current) observer.observe(pillarsRef.current);
    if (versatilityRef.current) observer.observe(versatilityRef.current);
    if (pricingRef.current) observer.observe(pricingRef.current);

    setIsHeroVisible(true);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      clearTimeout(fallbackTimer);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!loading && user) router.replace(chosenRoute('/dash'));
  }, [user, loading, router]);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      setTimeout(() => {
        const yOffset = -100;
        const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
        window.history.pushState(null, '', `#${id}`);
      }, 300);
    }
  };

  if (loading || user) return <LoadingScreen />;

  return (
    <div id="landing-root" className="flex flex-col min-h-screen bg-background text-foreground font-body overflow-x-hidden">
      <ScrollProgress />
      <Navigation isScrolled={isScrolled} isMenuOpen={isMenuOpen} setIsMenuOpen={setIsMenuOpen} scrollToSection={scrollToSection} />
      <Campaign.Provider value={state ?? {enabled:false,available:false}}><main className="flex-1 pt-20">
        <HeroSection isVisible={isHeroVisible} scrollToSection={scrollToSection} />

        <FactsStrip />
        <RatingSimulator />
        <HonestySection />
        <AgitationSection ref={agitationRef} isVisible={isAgitationVisible} />
        <PillarsSection ref={pillarsRef} isVisible={isPillarsVisible} />
        <SegmentsSection />
        <VersatilitySection ref={versatilityRef} isVisible={isVersatilityVisible} />
        <PricingSection ref={pricingRef} isVisible={isPricingVisible} />
        <FaqSection active={!!state?.enabled} />
        
        <section id="cta-final-section" className="relative w-full py-20 md:py-28 bg-[hsl(220_8%_6%)] text-white overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-[hsl(220_8%_4%)] via-[hsl(220_8%_6%)]/80 to-primary/10" />
          <div aria-hidden className="pointer-events-none absolute -top-20 right-10 h-72 w-72 rounded-full bg-primary/25 blur-[100px] animate-orb-slow" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-orange-500/15 blur-[100px] animate-orb-slow [animation-delay:-8s]" />
          <div className="container relative z-10 px-4 mx-auto text-center space-y-10">
            <header className="space-y-4">
              <h2 className="text-3xl md:text-5xl font-extrabold font-headline tracking-tight leading-tight">
                No próximo atendimento, <span className="text-primary italic">peça uma avaliação.</span>
              </h2>
              <p className="max-w-lg mx-auto text-sm md:text-lg font-medium text-white/80">
                Comece com um cliente. Envie seu link pelo WhatsApp e pergunte como foi a experiência. A primeira resposta já pode mostrar o que vale repetir ou melhorar.
              </p>
            </header>
            <GoogleButton cta="cta-final" label="Continuar com Google" size="lg" className="w-full sm:w-auto h-14 md:h-16 px-10 rounded-xl text-sm md:text-base font-bold gap-3 shadow-2xl shadow-primary/30 hover:scale-105 hover:shadow-primary/50 active:scale-95 transition-all bg-white text-black hover:bg-white/90 border-none" />
            <p className="text-xs md:text-sm font-bold text-white/70">Planos a partir de {state?.available ? promotional.starter : PLAN_PRICE.starter}/mês • 7 dias de garantia com reembolso integral</p>
          </div>
        </section>
      </main></Campaign.Provider>
      <Footer />
      <div className={cn("fixed inset-x-0 bottom-0 z-[60] md:hidden border-t bg-background/95 backdrop-blur px-4 py-3 transition-transform duration-300", showSticky ? "translate-y-0" : "translate-y-full")}>
        <GoogleButton cta="barra-mobile" label="Continuar com Google" className="w-full h-12 rounded-xl text-[11px] font-black uppercase tracking-widest gap-3 bg-white text-zinc-900 border border-zinc-300 hover:bg-zinc-100" />
      </div>
    </div>
  );
}
