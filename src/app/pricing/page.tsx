'use client';

import { pricingTour } from '@/lib/page-tours';

import { OnboardingTour } from '@/components/onboarding-tour';
import { trialDaysLeft } from '@/lib/trial';
import { campaignFields, checkoutUrl, getAttribution } from '@/lib/attribution';
import { trackEvent } from '@/lib/track';
import { choice, rememberPlan, FounderBanner, OfferPrice, useCampaign } from '@/components/founders';
import { plansBack, paymentReturn, dashboardEntry } from '@/lib/dashboard-entry';
import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { OperatorLine } from '@/components/operator-line';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { 
  Check, 
  ArrowRight, 
  Zap, 
  Star, 
  Shield, 
  ArrowLeft, 
  LogOut, 
  TrendingUp, 
  Layout, 
  Inbox, 
  Gem, 
  Sun, 
  Moon,
  Loader2,
  Lock,
  Sparkles,
  ChevronDown,
  Handshake,
  BadgeCheck,
  Headphones,
  CheckCircle2,
  Bot
, Rocket } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { syncMeta } from '@/lib/meta-pixel';
import { syncGoogle } from '@/lib/google-ads';
import { useUser, useAuth, useFirestore, useDoc } from '@/firebase';
import { doc } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { useTheme } from 'next-themes';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ThemeToggle } from '@/components/theme-toggle';
import { LoadingScreen } from '@/components/loading-screen';
import { planPrices } from '@/lib/plan-prices';
import { ppCaps, AI_MONTHLY_LIMIT } from '@/lib/pp-plans';

const FREE = ppCaps('free');
const PREMIUM = ppCaps('premium');
const PRO = ppCaps('pro');
const num = (n: number) => (n === Infinity ? 'Ilimitados' : String(n));

// Valores de página pública vêm de pp-plans.ts (mesma fonte do editor), então a tabela nunca diverge.
const COMPARE_ROWS: { label: string; premium?: string | boolean; pro?: string | boolean; header?: boolean }[] = [
  { label: 'O que mais agrega valor', header: true },
  { label: 'Respostas por IA (por mês)', premium: String(AI_MONTHLY_LIMIT.premium), pro: String(AI_MONTHLY_LIMIT.pro) },
  { label: 'Resposta automática assim que o depoimento chega', premium: false, pro: true },
  { label: 'Inbox privado de críticas', premium: true, pro: true },
  { label: 'Responder crítica por WhatsApp/e-mail com mensagem pronta', premium: true, pro: true },
  { label: 'Alerta de crítica por e-mail', premium: true, pro: true },
  { label: 'Busca automática de novas avaliações do Google', premium: false, pro: true },
  { label: 'Social Cards VIP (post e story)', premium: false, pro: true },
  { label: 'Métricas e relatório semanal', premium: false, pro: true },
  { label: 'Push no celular e lembrete diário para pedir avaliação', premium: false, pro: true },
  { label: 'Coleta de depoimento em vídeo', premium: false, pro: true },
  { label: 'Nota média real (inclui críticas privadas)', premium: true, pro: true },
  { label: 'Link de coleta e QR Code de balcão', premium: true, pro: true },
  { label: 'Empresas na conta', premium: String(PREMIUM.maxBusinesses), pro: String(PRO.maxBusinesses) },
  { label: 'Funções da página pública', header: true },
  { label: 'Depoimentos na página pública', premium: num(PREMIUM.selectionLimit), pro: num(PRO.selectionLimit) },
  { label: 'Botão de WhatsApp', premium: PREMIUM.whatsappButton, pro: PRO.whatsappButton },
  { label: 'Botão do site', premium: PREMIUM.externalSite, pro: PRO.externalSite },
  { label: 'Blocos Sobre e Horários', premium: PREMIUM.blocks.about, pro: PRO.blocks.about },
  { label: 'Seções de texto livres', premium: String(PREMIUM.customSections), pro: String(PRO.customSections) },
  { label: 'Layouts de depoimentos', premium: String(PREMIUM.layouts.length), pro: String(PRO.layouts.length) },
  { label: 'Perguntas frequentes, redes sociais e mapa', premium: PREMIUM.blocks.faq, pro: PRO.blocks.faq },
  { label: 'Reordenar os blocos da página', premium: PREMIUM.reorder, pro: PRO.reorder },
  { label: 'Cor secundária e link personalizado', premium: PREMIUM.secondaryColor, pro: PRO.secondaryColor },
  { label: 'Ocultar "Powered by Proova AI"', premium: PREMIUM.removeBranding, pro: PRO.removeBranding },
];

export default function PricingPage() {
  const { user, loading: authLoading } = useUser();
  const [showGuide, setShowGuide] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [preferred,setPreferred] = useState<string | null>(null);
  const [expectedDeal,setExpectedDeal] = useState(false);
  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const [profileTimeout, setProfileTimeout] = useState(false);

  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data: userData, loading: profileLoading } = useDoc(userDocRef);
  const effectiveUserData = user && userData?.id === user.uid ? userData : null;
  const ready = !authLoading && (!user || (!profileLoading && !!effectiveUserData));
  const {state, retry} = useCampaign(user, true, ready, effectiveUserData?.membershipStatus === 'base');
  useEffect(() => {
    setProfileTimeout(false);
    if (ready) return;
    const timer = setTimeout(() => setProfileTimeout(true), 15000);
    return () => clearTimeout(timer);
  }, [ready, user]);

  useEffect(() => {
    if (user && dashboardEntry(window.location.search) === 'payment') router.replace(paymentReturn);
  }, [user, router]);

  // Link compartilhável: /pricing?plan=gold|pro abre o plano já expandido.
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('plan');
      const saved = choice();
      const id = (p === 'pro' ? 'enterprise' : p) || saved?.plan;
      if (id && ['starter','gold','enterprise'].includes(id)) {
        setPreferred(id);
        setExpandedPlan(id);
        setExpectedDeal(!!saved?.promo);
      }
    } catch {}
  }, []);



  const status = useMemo(() => {
    if (!user) return 'guest';
    return (effectiveUserData?.membershipStatus || 'base').toLowerCase();
  }, [user, effectiveUserData]);

  const trialLeft = status === 'trial' ? trialDaysLeft((effectiveUserData as any)?.trialEndsAt) : 0;

  const membershipLabel = useMemo(() => {
    if (status === 'enterprise' || status === 'pro') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'MINHA CONTA';
    if (status === 'pilot') return 'PILOTO';
    if (status === 'guest') return 'Visitante';
    return 'SEM PLANO';
  }, [status]);

  if (!ready && profileTimeout) {
    return <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p role="alert">Não foi possível carregar seu cadastro. Verifique a conexão ou entre novamente.</p>
      <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
      <Button variant="outline" onClick={() => signOut(auth).then(() => router.replace('/login'))}>Entrar novamente</Button>
    </main>;
  }
  if (!ready) {
    return <LoadingScreen />;
  }

  // Os links de checkout vêm das variáveis NEXT_PUBLIC_CHECKOUT_STARTER / _MONTHLY / _YEARLY (produtos criados na Cakto).
  const CHECKOUT = {
    starter: process.env.NEXT_PUBLIC_CHECKOUT_STARTER || '',
    monthly: process.env.NEXT_PUBLIC_CHECKOUT_MONTHLY || '',
    yearly: process.env.NEXT_PUBLIC_CHECKOUT_YEARLY || '',
  };
  const prices = planPrices(state);
  const promo = !!prices?.promo;
  async function checkout(plan: {id:string; checkoutUrl:string}) {
    if (busy || !state || state.error) return;
    if (promo && (!user || user.isAnonymous)) {
      rememberPlan(plan.id, true);
      router.push('/signup');
      return;
    }
    const currentPlan = status === 'pro' ? 'enterprise' : status;
    if (['starter', 'gold', 'enterprise'].includes(currentPlan) && currentPlan !== plan.id) {
      const benefit = state.badge ? ' O preço de fundador da assinatura anterior não será transferido.' : '';
      if (!window.confirm('Após a confirmação do pagamento, o novo plano substituirá o atual e a assinatura anterior poderá ser cancelada imediatamente.' + benefit + ' Confira o cancelamento na Cakto para evitar cobranças em duplicidade. Continuar?')) return;
    }
    if (!promo && expectedDeal && !window.confirm('O desconto não está disponível. Deseja seguir com o preço normal exibido?')) return;
    setBusy(true);
    setNotice('');
    try {
      let url = plan.checkoutUrl;
      if (promo && user) {
        const response = await fetch('/api/founders', {
          method:'POST', signal:AbortSignal.timeout(15000),
          headers:{'Content-Type':'application/json',Authorization:'Bearer ' + await user.getIdToken()},
          body:JSON.stringify({plan:plan.id}),
        });
        if (!response.ok) {
          if (response.status === 409) {
            setExpectedDeal(true);
            retry();
            setNotice('A oferta mudou. Confira o preço atualizado antes de continuar.');
          } else setNotice('Não foi possível reservar. Confira seu login e tente novamente.');
          return;
        }
        url = (await response.json()).url;
      }
      if (!url) throw Error();
      const origin = user && !user.isAnonymous
        ? campaignFields(effectiveUserData?.attribution) ?? campaignFields(effectiveUserData?.paymentAttribution)
        : getAttribution();
      url = checkoutUrl(url, origin);
      if ((user && !user.isAnonymous ? effectiveUserData?.attribution : getAttribution())?.qr)
        trackEvent('qr_checkout', plan.id, origin?.source || 'sem-origem');
      trackEvent('checkout_click', 'planos-' + plan.id, origin?.source || 'sem-origem');
      try {
        sessionStorage.removeItem('proova-choice');
        sessionStorage.setItem('proova_checkout', String(Date.now()));
      } catch {}
      await Promise.all([syncMeta(user, true), syncGoogle(user, true)]);
      window.location.assign(url);
    } catch { setNotice('Não foi possível abrir o checkout. Tente novamente.'); }
    finally { setBusy(false); }
  }
  const ctaFor = (active: boolean, url: string) => (active ? 'Plano Ativo' : promo ? (!user || user.isAnonymous ? 'Criar conta para continuar' : 'Ir ao checkout de fundador') : url ? 'Garantir meu acesso' : 'Checkout em configuração');

  const plans = [
    {
      id: 'starter',
      name: "Starter",
      offer: prices?.starter,
      period: "/mês",
      description: "Para começar e testar",
      icon: Rocket,
      highlight: false,
      cta: ctaFor(status === 'starter', CHECKOUT.starter),
      disabled: status === 'starter' || !promo && !CHECKOUT.starter,
      checkoutUrl: CHECKOUT.starter,
      benefits: [
        `Respostas por IA (Gemini): até ${AI_MONTHLY_LIMIT.premium} por mês`,
        "Inbox privado para responder a críticas, com alertas por e-mail",
        "Responda o cliente em 1 toque pelo WhatsApp ou e-mail, com mensagem pronta",
        "Link de coleta e QR Code de balcão",
        `Página pública com botão de WhatsApp, Sobre, Horários e ${PREMIUM.customSections} seções de texto livres`,
        `Até ${PREMIUM.selectionLimit} depoimentos na página`,
        "Quando quiser crescer, é só migrar para o plano completo"
      ]
    },
    {
      id: 'gold',
      name: "Proova AI mensal",
      offer: prices?.monthly,
      period: "/mês",
      description: "Todos os recursos, sem fidelidade",
      icon: Star,
      highlight: true,
      cta: ctaFor(status === 'gold', CHECKOUT.monthly),
      disabled: status === 'gold' || !promo && !CHECKOUT.monthly,
      checkoutUrl: CHECKOUT.monthly,
      benefits: [
        `Respostas por IA (Gemini): até ${AI_MONTHLY_LIMIT.pro} por mês, com resposta automática assim que o depoimento chega`,
        "Busca automática das novas avaliações do Google",
        "Social Cards VIP (Post e Story)",
        "Métricas e relatório semanal por e-mail",
        "Inbox privado para responder a críticas, com alertas por e-mail e no celular",
        "Responda o cliente em 1 toque pelo WhatsApp ou e-mail, com mensagem pronta e sugestão da IA",
        "Coleta de depoimento em vídeo",
        "Lembrete diário no celular para pedir avaliação",
        "Até 5 empresas na mesma conta",
        "Suporte prioritário no chat do app",
        "Página pública completa: 4 layouts, depoimentos ilimitados, cores, WhatsApp e site",
        "Studio da página: Sobre, Horários, Perguntas, Redes sociais e Mapa, com até 20 seções livres",
        "Remova o \"Powered by Proova AI\" da sua página"
      ]
    },
    {
      id: 'enterprise',
      name: "Proova AI anual",
      offer: prices?.yearly,
      period: "/ano",
      description: prices?.yearly.original ? `${prices.yearly.price} por ano. Equivale a R$ 41,25/mês.` : "Os mesmos recursos, 2 meses grátis (equivale a R$ 75,00/mês)",
      icon: Zap,
      highlight: false,
      cta: ctaFor(status === 'enterprise' || status === 'pro', CHECKOUT.yearly),
      disabled: status === 'enterprise' || status === 'pro' || !promo && !CHECKOUT.yearly,
      checkoutUrl: CHECKOUT.yearly,
      benefits: [prices?.yearly.original ? "Economia de R$ 98,89 em relação a 12 mensalidades de fundador" : "Tudo do plano mensal, pagando uma vez por ano com 2 meses grátis", `Respostas por IA (Gemini): até ${AI_MONTHLY_LIMIT.pro} por mês, com resposta automática assim que o depoimento chega`,
        "Busca automática das novas avaliações do Google",
        "Social Cards VIP (Post e Story)",
        "Métricas e relatório semanal por e-mail",
        "Inbox privado para responder a críticas, com alertas por e-mail e no celular",
        "Responda o cliente em 1 toque pelo WhatsApp ou e-mail, com mensagem pronta e sugestão da IA",
        "Coleta de depoimento em vídeo",
        "Lembrete diário no celular para pedir avaliação",
        "Até 5 empresas na mesma conta",
        "Suporte prioritário no chat do app",
        "Página pública completa: 4 layouts, depoimentos ilimitados, cores, WhatsApp e site",
        "Studio da página: Sobre, Horários, Perguntas, Redes sociais e Mapa, com até 20 seções livres",
        "Remova o \"Powered by Proova AI\" da sua página"
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-background font-body text-foreground flex flex-col overflow-x-hidden">
      {showGuide && <OnboardingTour immediate steps={pricingTour} onFinish={() => setShowGuide(false)} />}
      <header className="bg-surface border-b h-16 md:h-28 flex items-center px-2 md:px-4 fixed top-0 w-full z-[100] shadow-sm backdrop-blur-md bg-surface/95">
        <div className="flex items-center gap-2 md:gap-4 flex-1">
          <Link href={user ? plansBack : "/"} aria-label="Voltar">
            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary transition-all border-none shadow-none bg-transparent hover:bg-transparent select-none">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div className="flex items-center group -ml-2">
            <div className="relative w-[140px] h-[46px] md:w-[320px] md:h-[106px]">
              <Image src="/logo-proovaai-whitemode.png" alt="Logo" fill className="object-contain object-left dark:hidden" priority />
              <Image src="/logo-proovaai-darkmode.png" alt="Logo" fill className="object-contain object-left hidden dark:block" priority />
            </div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2 md:gap-4">
          <ThemeToggle className="flex border-none bg-transparent shadow-none hover:bg-transparent" />
          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 md:h-12 px-1 md:px-2 gap-1.5 md:gap-2 rounded-xl hover:bg-primary/5 group transition-all active:bg-primary/10 shadow-none focus-visible:ring-0">
                  <div className="flex flex-col items-end">
                    <span className="text-[9px] md:text-[11px] uppercase tracking-widest font-black text-primary leading-tight group-hover:opacity-80 transition-opacity">{membershipLabel}</span>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2 shadow-xl bg-background border">
                <DropdownMenuLabel className="px-3 py-2 text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Minha Conta</DropdownMenuLabel>
                <DropdownMenuSeparator className="mx-1" />
                <DropdownMenuItem onClick={() => router.push(plansBack)} className="rounded-xl font-bold py-2.5 cursor-pointer">Dashboard</DropdownMenuItem>
                <DropdownMenuSeparator className="mx-1" />
                <DropdownMenuItem onClick={() => signOut(auth)} className="rounded-xl text-destructive font-bold py-2.5 cursor-pointer">Sair</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <main className="flex-1 pt-24 md:pt-40 pb-20 px-4 container max-w-4xl mx-auto flex flex-col space-y-12 md:space-y-16">
        <section className="text-center space-y-4 animate-in fade-in slide-in-from-top-4 duration-700">
           <Badge variant="secondary" className="bg-primary/10 text-primary border-none text-[8px] md:text-[10px] font-black uppercase tracking-widest px-3 md:px-4 py-1">Níveis de Estratégia</Badge>
           <h1 className="text-3xl md:text-6xl font-black font-headline tracking-tighter leading-[1.1]">
             Escolha o seu Nível de <br className="hidden sm:block" />
             <span className="inline-block bg-clip-text text-transparent bg-gradient-to-r from-primary via-orange-300 to-primary italic animate-text-shine bg-[length:200%_auto] pr-2">Autoridade.</span>
           </h1>
           <button type="button" onClick={() => setShowGuide(true)} className="text-xs font-bold text-primary hover:underline">Como funciona</button>
           <p className="text-muted-foreground font-medium text-xs md:text-lg max-w-xl mx-auto leading-relaxed px-4">
             {preferred ? 'O plano que você escolheu aparece primeiro. Confira o valor e continue para a Cakto.' : 'Escolha o plano para sua empresa.'}
           </p>
           {(status === 'base' || status === 'lead') && user && (
             <p className="mx-auto max-w-xl rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs md:text-sm font-bold">Confira o plano e o valor antes de pagar. Pague com o e-mail desta conta ({(effectiveUserData as any)?.email || 'o e-mail do cadastro'}) para vincular a assinatura. Garantia de 7 dias com reembolso integral.</p>
           )}
           {status === 'expired' && (
             <p className="mx-auto max-w-xl rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs md:text-sm font-bold">Seu plano não está ativo: o painel, o link de coleta e a página pública estão fora do ar. Assine Premium ou PRO para reativar tudo na hora; seus dados estão salvos.</p>
           )}
           {status === 'trial' && (
             <p className="mx-auto max-w-xl rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs md:text-sm font-bold">Seu teste termina em {trialLeft === 0 ? 'poucas horas' : `${trialLeft} ${trialLeft === 1 ? 'dia' : 'dias'}`}. Sem assinatura, o painel, o link de coleta, a página pública e o widget saem do ar.</p>
           )}
        </section>

        {state && <FounderBanner state={state} />}
        {state?.badge && !state.error && !promo && (
          <p className="mx-auto max-w-xl text-center text-sm font-medium">
            Seu preço de fundador continua valendo nas renovações enquanto a mesma assinatura permanecer ativa.
          </p>
        )}
        {!state && <p role="status" className="text-center text-sm">Conferindo os preços da sua conta…</p>}
        {state?.error && <div role="alert" className="text-center text-sm">
          Não foi possível verificar os preços. <button onClick={retry} className="underline">Tentar novamente</button>
        </div>}
        {expectedDeal && state && !state.error && !promo && <p role="alert">Desconto indisponível para esta conta. Confira os preços normais antes de pagar.</p>}
        {notice && <p role="alert">{notice}</p>}
        <section className="space-y-4">
          {plans.slice().sort((a,b) => Number(b.id === preferred) - Number(a.id === preferred)).map((plan, index) => {
            const isExpanded = expandedPlan === plan.id;
            const isCurrent = status === plan.id || (plan.id === 'enterprise' && status === 'pro');

            return (
              <Collapsible
                key={plan.id}
                data-tour={index === 0 ? 'plans' : undefined}
                open={isExpanded}
                onOpenChange={() => setExpandedPlan(isExpanded ? null : plan.id)}
                className="w-full"
              >
                <Card 
                  className={cn(
                    "relative overflow-hidden border-none shadow-xl transition-all duration-300 rounded-[2rem]",
                    plan.highlight ? "bg-primary text-white" : "bg-card text-card-foreground hover:bg-muted/10 border"
                  )}
                >
                  <CollapsibleTrigger asChild>
                    <div className="p-5 md:p-8 cursor-pointer select-none">
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 md:gap-6">
                        <div className="flex items-center gap-4 md:gap-5 flex-1 w-full sm:w-auto">
                          <div className={cn(
                            "p-3 md:p-4 rounded-2xl shrink-0 transition-transform duration-500 shadow-inner",
                            plan.highlight ? "bg-white/10" : "bg-primary/10"
                          )}>
                            <plan.icon className={cn("w-5 h-5 md:w-7 md:h-7", plan.highlight ? "text-white" : "text-primary")} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={cn(
                                "text-lg md:text-2xl font-black uppercase tracking-tight truncate",
                                plan.id === 'gold' && "inline-block bg-clip-text text-transparent bg-gradient-to-r from-white via-orange-200 to-white animate-text-shine bg-[length:200%_auto]"
                              )}>{plan.name}</h3>
                              
                              {isCurrent && (
                                <div className="flex items-center gap-1 animate-in zoom-in duration-500">
                                   <BadgeCheck className="w-5 h-5 text-green-500" />
                                   <span className={cn(
                                     "text-[7px] md:text-[8px] font-black uppercase tracking-widest",
                                     plan.highlight ? "text-white/80" : "text-primary"
                                   )}>PLANO ATUAL</span>
                                </div>
                              )}

                              {plan.highlight && !isCurrent && (
                                <Badge className="bg-white text-primary text-[7px] md:text-[8px] font-black uppercase h-4 px-1.5 border-none">RECOMENDADO</Badge>
                              )}
                            </div>
                            <p className={cn("text-[8px] md:text-[10px] font-black uppercase tracking-widest opacity-70", plan.highlight ? "text-white" : "text-primary")}>
                              {state && !state.error ? plan.description : null}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-6 md:gap-10 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-none border-white/10">
                          <div className="text-left sm:text-right">
                            {plan.offer && <OfferPrice offer={plan.offer} />}
                            <p className="text-lg md:text-2xl font-black leading-none">{plan.offer?.price ?? '…'}</p>
                            <p className="text-[8px] md:text-[10px] font-bold uppercase opacity-60">{plan.period}</p>
                          </div>
                          <div className={cn(
                            "p-2 md:p-2.5 rounded-full transition-transform duration-300",
                            isExpanded && "rotate-180",
                            plan.highlight ? "bg-white/10" : "bg-muted"
                          )}>
                            <ChevronDown className="w-4 h-4 md:w-5 md:h-5" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </CollapsibleTrigger>

                  <CollapsibleContent className="animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className={cn(
                      "px-5 md:px-8 pb-8 pt-2 space-y-6 md:space-y-8",
                      plan.highlight ? "border-t border-white/10" : "border-t border-border"
                    )}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 pt-4 md:pt-6">
                        {plan.benefits.map((benefit, idx) => (
                          <div key={idx} className="flex items-start gap-3">
                            <div className={cn(
                              "mt-1 p-0.5 rounded-full shrink-0",
                              plan.highlight ? "bg-white/20" : "bg-primary/10"
                            )}>
                              <Check className="w-3 h-3 md:w-3.5 md:h-3.5" />
                            </div>
                            <span className="text-xs md:sm font-bold leading-relaxed">{benefit}</span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-4">
                        <Button 
                          onClick={() => void checkout(plan)}
                          disabled={plan.disabled || busy || !state || state.error}
                          className={cn(
                            "w-full h-14 md:h-16 rounded-2xl text-[9px] sm:text-sm font-black uppercase tracking-tight sm:tracking-widest shadow-2xl transition-all active:scale-95 gap-3",
                            plan.highlight 
                              ? "bg-white text-primary hover:bg-zinc-100" 
                              : "bg-primary text-white hover:bg-primary/90"
                          )}
                        >
                          {busy ? 'Aguarde…' : !state ? 'Conferindo preços…' : state.error ? 'Preço indisponível' : plan.cta} <ArrowRight className="w-4 h-4 md:w-5 md:h-5" />
                        </Button>
                        {notice && <p className="mt-2 text-sm">{notice}</p>}
                        {!plan.disabled && (
                          <p className={cn(
                            "text-[7px] md:text-[8px] font-black uppercase tracking-[0.2em] text-center mt-4 opacity-50 px-2",
                            plan.highlight ? "text-white" : "text-muted-foreground"
                          )}>
                             {promo ? 'Conclua em até 15 minutos com o e-mail da sua conta. Confira o valor na Cakto antes de pagar.' : 'Pagamento via Cakto • Cancelamento sem multa'}
                          </p>
                        )}
                      </div>
                    </div>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            );
          })}
        </section>

        <section className="space-y-4">
          <div className="text-center space-y-2">
            <h2 data-tour="compare" className="text-xl md:text-2xl font-black font-headline uppercase tracking-tight">Compare os planos</h2>
            <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">O que cada nível libera</p>
          </div>
          <Card className="rounded-[1.5rem] border shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[10px] md:text-xs">
                <thead>
                  <tr className="border-b bg-muted/30 font-black uppercase tracking-widest">
                    <th className="p-3 md:p-4">Recurso</th>
                    <th className="p-3 md:p-4 text-center">Starter</th>
                    <th className="p-3 md:p-4 text-center text-primary">Proova AI (mensal e anual)</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map((row) => row.header ? (
                    <tr key={row.label} className="border-b bg-primary/5">
                      <td colSpan={3} className="p-3 md:p-4 font-black uppercase tracking-widest text-primary text-[10px]">{row.label}</td>
                    </tr>
                  ) : (
                    <tr key={row.label} className="border-b last:border-0">
                      <td className="p-3 md:p-4 font-bold leading-snug">{row.label}</td>
                      {([row.premium, row.pro] as (string | boolean)[]).map((v, i) => (
                        <td key={i} className="p-3 md:p-4 text-center font-black">
                          {v === true ? <Check className="w-4 h-4 mx-auto text-green-600" /> : v === false ? <span className="opacity-25">—</span> : v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>

        <section className="space-y-6 md:space-y-8 pt-4 md:pt-8">
           <div className="text-center space-y-2">
              <h2 data-tour="plans-faq" className="text-xl md:text-2xl font-black font-headline uppercase tracking-tight">Perguntas Frequentes</h2>
              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Esclareça suas dúvidas técnicas e comerciais</p>
           </div>
           
           <Accordion type="single" collapsible className="w-full space-y-3 md:space-y-4">
             {[
               { q: "Os preços podem mudar?", a: "Os preços de novas contratações podem mudar. Para assinaturas regulares, avisamos com antecedência sobre reajustes. O preço de fundador vale enquanto a mesma assinatura permanecer ativa, inclusive nas renovações mensais ou anuais." },
               { q: "Posso cancelar minha assinatura quando quiser?", a: "Sim. A Proova não possui fidelidade. Você pode cancelar sua assinatura mensal diretamente no painel ou via suporte a qualquer momento, sem taxas ocultas." },
               { q: "O Proova AI melhora meu posicionamento no Google?", a: "Não prometemos posição no Google. O que o Proova faz é facilitar que seus clientes, de qualquer nota, deixem também uma avaliação genuína no seu perfil, e ajudar você a responder às avaliações. Avaliações constantes e reais ajudam sua reputação, mas o ranking é decidido pelo Google." },
               { q: "O que acontece se eu cancelar ou trocar de plano?", a: "Se você é fundador, cancelar a assinatura ou trocar de plano encerra o desconto. Seus depoimentos, a configuração da página e o Studio ficam salvos. Os recursos que o novo plano não cobre deixam de aparecer na sua página pública e voltam assim que você reativar o plano." },
               { q: "Como funciona o suporte VIP?", a: "Clientes do plano Proova AI (mensal e anual) possuem fila prioritária em nosso chat de suporte e atendimento especializado por consultores estratégicos de prova social." }
             ].map((faq, idx) => (
               <AccordionItem key={idx} value={`item-${idx}`} className="border rounded-[1.5rem] px-5 md:px-6 bg-card shadow-sm overflow-hidden">
                 <AccordionTrigger className="hover:no-underline text-[11px] md:text-sm font-black uppercase tracking-tight text-left py-5 md:py-6">
                   {faq.q}
                 </AccordionTrigger>
                 <AccordionContent className="text-muted-foreground font-medium pb-5 md:pb-6 text-xs md:text-base leading-relaxed">
                   {faq.a}
                 </AccordionContent>
               </AccordionItem>
             ))}
           </Accordion>
        </section>

        <section className="p-6 md:p-12 rounded-[2.5rem] md:rounded-[3rem] bg-muted/20 border-2 border-dashed border-muted-foreground/10 text-center space-y-6 md:space-y-8">
           <div className="mx-auto w-12 h-12 md:w-16 md:h-16 rounded-2xl md:rounded-3xl bg-background flex items-center justify-center text-primary shadow-xl ring-1 ring-primary/5">
              <Handshake className="w-6 h-6 md:w-8 md:h-8" />
           </div>
           <div className="space-y-2">
              <h3 className="text-xl md:text-2xl font-black font-headline uppercase">Plano Corporativo?</h3>
              <p className="text-xs md:text-sm text-muted-foreground font-medium max-w-sm mx-auto">Para redes de franquias ou agências com múltiplos clientes, oferecemos condições especiais.</p>
           </div>
           <Button variant="outline" onClick={() => router.push('/support')} className="w-full sm:w-auto h-12 md:h-14 px-10 rounded-xl md:rounded-2xl font-black uppercase tracking-widest gap-2 border-primary/20 text-primary hover:bg-primary hover:text-white transition-all text-[10px] md:text-xs">
              <Headphones className="w-4 h-4 md:w-5 md:h-5" /> Falar com Consultor
           </Button>
        </section>
      </main>

      <footer className="py-12 md:py-20 border-t bg-background/50 flex flex-col items-center gap-6 md:gap-8 text-center mt-auto">
        <div className="relative w-[140px] h-[46px] md:w-[220px] h-[73px]">
          <Image src="/logo-proovaai-whitemode.png" alt="Logo Footer" fill className="dark:hidden object-contain opacity-30 grayscale" priority />
          <Image src="/logo-proovaai-darkmode.png" alt="Logo Footer" fill className="hidden dark:block object-contain opacity-30 grayscale" priority />
        </div>
        <div className="space-y-1">
          <p className="text-[8px] md:text-[9px] text-muted-foreground font-black uppercase tracking-[0.3em] px-4">© 2026 PROOVA TECHNOLOGY - ESTRATÉGIA EM REPUTAÇÃO</p>
          <div className="flex items-center justify-center gap-4 pt-2">
             <Link href="/terms" className="text-[8px] font-bold uppercase text-muted-foreground hover:text-primary transition-colors">Termos</Link>
             <Link href="/privacy" className="text-[8px] font-bold uppercase text-muted-foreground hover:text-primary transition-colors">Privacidade</Link>
          </div>
          <div className="pt-2"><OperatorLine /></div>
        </div>
      </footer>
    </div>
  );
}
