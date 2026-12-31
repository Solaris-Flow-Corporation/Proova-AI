'use client';

import { metricsTour } from '@/lib/page-tours';

import { metricsFor, canSendReport, baselineFor, parseBaseline } from '@/lib/metrics';
import { vocabFor, capFirst } from '@/lib/business';
import { AppSideMenu } from '@/components/app-menu';
import { useMemo, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { 
  BarChart3, 
  Loader2, 
  TrendingUp,
  User,
  LogOut,
  Inbox,
  Gem,
  Star,
  MousePointer2,
  Mail,
  Lock,
  Globe,
  MessageCircle,
  Zap,
  TrendingDown,
  Headphones,
  Settings,
  LayoutGrid as LayoutGridIcon,
  ImageIcon,
  BarChart3 as BarChart3Icon,
  Menu,
  CircleHelp, Link2
} from 'lucide-react';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from '@/components/ui/sheet';
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  ChartContainer, 
  ChartTooltip, 
  ChartTooltipContent,
  ChartConfig
} from '@/components/ui/chart';
import { 
  Bar, 
  BarChart, 
  CartesianGrid, 
  XAxis, 
  YAxis, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { useActiveBusiness } from '@/hooks/use-business';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { doc, collection, FieldPath, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useGoogleRating } from '@/hooks/use-google-rating';
import { Input } from '@/components/ui/input';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { sendWeeklyPerformanceReport } from '@/app/actions/report-actions';
import { ThemeToggle } from '@/components/theme-toggle';
import { PageSkeleton } from '@/components/page-skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { OnboardingTour } from '@/components/onboarding-tour';
import { usePageTour } from '@/hooks/use-page-tour';

function HelpTip({ text }: { text: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="O que significa?" className="text-muted-foreground/50 hover:text-primary transition-colors">
          <CircleHelp className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64 rounded-2xl p-4 text-xs font-medium leading-relaxed">{text}</PopoverContent>
    </Popover>
  );
}

export default function MetricsPage() {
  const active = useActiveBusiness();
  return <BusinessMetrics key={JSON.stringify([active.user?.uid, active.businessId, active.business?.googlePlaceId])} active={active} />;
}

function BusinessMetrics({ active }: { active: ReturnType<typeof useActiveBusiness> }) {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  
  const [period, setPeriod] = useState<'7' | '30' | 'all'>('7');
  const [isSendingReport, setIsSendingReport] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { userData: person, business, businessId, loading: userDataLoading, hasNoBusiness } = active;
  const baseline = baselineFor(person?.googleBaselines, businessId ?? '', business?.googlePlaceId);
  const vocab = vocabFor(business?.businessType);
  useEffect(() => { if (hasNoBusiness) router.replace('/settings?aba=empresa'); }, [hasNoBusiness, router]);
  const googleNow = useGoogleRating(business?.googlePlaceId ? businessId : null);
  const [blRating, setBlRating] = useState('');
  const [blCount, setBlCount] = useState('');
  const saveBaseline = async () => {
    const values = parseBaseline(blRating, blCount);
    if (!userDocRef || !businessId || !values) {
      toast({ variant: 'destructive', title: 'Confira os valores', description: 'Informe a nota de 1 a 5 com até uma casa decimal e uma quantidade inteira de avaliações.' });
      return;
    }
    try {
      await updateDoc(userDocRef, new FieldPath('googleBaselines', businessId), {
        ...values, placeId: business?.googlePlaceId ?? null, source: 'self', at: serverTimestamp(),
      });
      toast({ title: 'Ponto de partida salvo' });
    } catch { toast({ variant: 'destructive', title: 'Não foi possível salvar' }); }
  };
  const tour = usePageTour(userDocRef, person, 'metricsTourDone');
  const isPremiumUser = canSendReport(person);

  const testimonialsQuery = useMemo(() => {
    if (!db || !businessId) return null;
    return collection(db, 'businesses', businessId, 'testimonials');
  }, [db, businessId]);

  const { data: rawTestimonials, loading: testimonialsLoading, error: publicError } = useCollection(testimonialsQuery);
  // Críticas privadas (Inbox) também entram na nota: a média tem que refletir a realidade.
  const privateQuery = useMemo(() => (db && businessId ? collection(db, 'businesses', businessId, 'private_feedbacks') : null), [db, businessId]);
  const { data: rawPrivate, loading: privateLoading, error: privateError } = useCollection(privateQuery);

  const pendingTestimonialsCount = useMemo(() => {
    if (!rawTestimonials) return 0;
    return rawTestimonials.filter((t: any) => t.status === 'pending').length;
  }, [rawTestimonials]);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [user, authLoading, router]);

  const handleSendWeeklyReport = async () => {
    if (!user) return;
    if (!isPremiumUser) {
      router.push('/pricing');
      return;
    }
    setIsSendingReport(true);
    try {
      const result = await sendWeeklyPerformanceReport(await user.getIdToken(), businessId);
      if (result.success) {
        toast({ 
          title: "Relatório Enviado!", 
          description: "Os dados de performance foram enviados para o seu e-mail." 
        });
      } else {
        throw new Error(result.error);
      }
    } catch (e: any) { 
      toast({ variant: "destructive", title: "Erro", description: e.message }); 
    } finally { 
      setIsSendingReport(false); 
    }
  };

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const stats = useMemo(() => metricsFor(rawTestimonials ?? [], rawPrivate ?? [], period, business?.purgedRatings, Math.max(now, Date.now())),
    [rawTestimonials, rawPrivate, period, business?.purgedRatings, now]);

  const openings = business?.collectionViewCount || 0;
  const visits = business?.ppVisitCount || 0;
  const clicks = business?.whatsappClickCount || 0;
  const received = business?.testimonialsCount || 0;

  const chartConfig: ChartConfig = {
    count: {
      label: "Depoimentos",
      color: "hsl(var(--primary))",
    }
  };

  const membershipLabel = useMemo(() => {
    const status = person?.membershipStatus;
    if (status === 'enterprise') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'EM TESTE';
    if (status === 'expired') return 'EXPIRADO';
    return 'SEM PLANO';
  }, [person]);

  if (publicError || privateError) {
    return <main className="p-8 text-center">Não foi possível carregar as métricas. <Button onClick={() => window.location.reload()}>Tentar novamente</Button></main>;
  }
  if (authLoading || userDataLoading || testimonialsLoading || privateLoading || !business) {
    return <PageSkeleton />;
  }

  return (
    <div className="min-h-screen bg-muted/20 flex flex-col font-body text-foreground overflow-x-hidden">
      {tour.open && <OnboardingTour steps={metricsTour} onFinish={tour.finish} />}
      <header className="bg-surface border-b h-16 md:h-20 flex items-center px-2 md:px-4 fixed top-0 w-full z-[120] shadow-sm backdrop-blur-md bg-surface/95">
        <div className="flex items-center gap-2 flex-1">
          <button 
            ref={toggleButtonRef}
            type="button"
            onClick={() => setIsMenuOpen((o) => !o)}
            className="h-10 w-10 rounded-xl hover:bg-primary/5 text-primary border border-primary/10 transition-all flex items-center justify-center focus:outline-none z-[150] relative"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5">
              <line x1="4" y1="7" x2="20" y2="7" className={cn("origin-center transition-all", isMenuOpen ? "translate-y-[5px] rotate-45" : "")} />
              <line x1="4" y1="12" x2="20" y2="12" className={cn("origin-center transition-all", isMenuOpen ? "opacity-0" : "")} />
              <line x1="4" y1="17" x2="20" y2="17" className={cn("origin-center transition-all", isMenuOpen ? "-translate-y-[5px] -rotate-45" : "")} />
            </svg>
          </button>
          <Link href="/dash" className="flex items-center group -ml-2">
            <div className="relative w-[140px] h-[46px] md:w-[280px] md:h-[93px]">
              <Image src="/logo-proovaai-whitemode.png" alt="Logo" fill className="object-contain object-left dark:hidden" priority />
              <Image src="/logo-proovaai-darkmode.png" alt="Logo" fill className="object-contain object-left hidden dark:block" priority />
            </div>
          </Link>
        </div>

        <div className="ml-auto flex items-center gap-2 md:gap-4">
          <ThemeToggle className="flex border-none bg-transparent shadow-none hover:bg-transparent focus-visible:ring-0" />
        </div>
      </header>

      <AppSideMenu companySlug={business?.companySlug} open={isMenuOpen} onOpenChange={setIsMenuOpen} toggleRef={toggleButtonRef} companyName={business?.companyName} membershipLabel={membershipLabel} isAdmin={person?.isAdmin === true} pendingCount={pendingTestimonialsCount} />

      <main className="flex-1 p-4 md:p-8 space-y-12 max-w-7xl mx-auto w-full pt-24 md:pt-32 pb-12">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl md:text-3xl font-bold font-headline tracking-tight flex items-center gap-3">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <BarChart3 className="w-6 h-6" />
                </div>
                Proova AI Analytics
              </h1>
              <p className="text-xs md:text-sm text-muted-foreground font-medium">Análise de impacto e conversão da sua autoridade digital.</p>
              <button type="button" onClick={tour.start} className="mt-1 text-[10px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1.5"><CircleHelp className="w-3.5 h-3.5" /> Como funciona</button>
            </div>
          </div>

          <div className="flex flex-col items-end gap-3 w-full sm:w-auto">
            <div data-tour="m-period" className="w-full sm:w-48">
              <Select value={period} onValueChange={(val: any) => setPeriod(val)}>
                <SelectTrigger className="h-11 rounded-xl bg-surface border-primary/20 text-[11px] font-bold uppercase tracking-wider focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                  <SelectValue placeholder="Período" />
                </SelectTrigger>
                <SelectContent align="end" className="rounded-xl bg-surface">
                  <SelectItem value="7" className="text-xs font-medium">Últimos 7 dias</SelectItem>
                  <SelectItem value="30" className="text-xs font-medium">Últimos 30 dias</SelectItem>
                  <SelectItem value="all" className="text-xs font-medium">Todo o período</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <button 
              data-tour="m-report"
              onClick={handleSendWeeklyReport} 
              disabled={isSendingReport} 
              className={cn(
                "text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:underline disabled:opacity-50 transition-all",
                isPremiumUser ? "text-primary" : "text-muted-foreground opacity-50"
              )}
            >
              {isSendingReport ? <Loader2 className="w-3 h-3 animate-spin" /> : <Mail className="w-3 h-3" />} 
              {!isPremiumUser && <Lock className="w-2.5 h-2.5" />} 
              Relatório semanal por e-mail
            </button>
          </div>
        </header>

        <section data-tour="m-gboost" className="space-y-6">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Avaliações e convites ao Google</h2>
          </div>
          <div className="grid gap-4 md:gap-6 grid-cols-2 lg:grid-cols-4">
            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem]">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Depoimentos aprovados</p><HelpTip text={`Depoimentos de ${vocab.clientes} recebidos no período escolhido e já aprovados.`} /></div>
                <BarChart3 className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black">{stats.total}</div>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Recebidos no período</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem]">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Média do período</p><HelpTip text="Nota média (de 1 a 5 estrelas) de todas as avaliações do período, inclusive as críticas privadas do Inbox. É a nota real do seu atendimento." /></div>
                <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black">{stats.avgRating}</div>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Aprovados e Inbox</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem]">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Cliques no Maps</p><HelpTip text={`Quantas vezes o link de avaliação do Google foi acionado. Contagem acumulada desde o início.`} /></div>
                <MousePointer2 className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black">{business?.googleRedirectCount || 0}</div>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Cliques acumulados</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem] bg-primary/5 border border-primary/10">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-primary">Cliques por 100 envios</p><HelpTip text={`Cliques no Google em relação a todos os envios, inclusive privados e pendentes. A publicação no Google não é confirmada.`} /></div>
                <TrendingUp className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black text-primary">
                  {received ? Math.round(((business.googleRedirectCount || 0) / received) * 100) : '—'}
                </div>
                <p className="text-[9px] text-primary/60 uppercase font-bold">Google · acumulado</p>
              </CardContent>
            </Card>
          </div>
        </section>

        <section data-tour="m-bio" className="space-y-6">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" />
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Link na bio · acumulado</h2>
          </div>
          <div className="grid gap-4 md:gap-6 grid-cols-2 lg:grid-cols-4">
            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem]">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Visitas Link in Bio</p><HelpTip text="Quantas vezes a sua página pública (Link in Bio) foi aberta. Contagem acumulada." /></div>
                <Globe className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black">{business?.ppVisitCount || 0}</div>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Visualizações da página</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem]">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Cliques WhatsApp</p><HelpTip text="Quantas vezes tocaram no botão de WhatsApp da sua página pública. Contagem acumulada." /></div>
                <MessageCircle className="w-4 h-4 text-green-500" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="text-2xl font-black">{business?.whatsappClickCount || 0}</div>
                <p className="text-[9px] text-muted-foreground uppercase font-bold">Intenções de contato</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem] bg-green-500/5 border border-green-500/10 col-span-2">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-green-600">Cliques por 100 visitas</p><HelpTip text="Cliques no WhatsApp por 100 visitas acumuladas. Uma pessoa pode clicar mais de uma vez." /></div>
                <TrendingUp className="w-4 h-4 text-green-600" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="flex items-end gap-3">
                  <div className="text-3xl font-black text-green-600">{visits ? Math.round(clicks / visits * 100) : '—'}</div>
                  <Badge variant="outline" className="mb-1 text-[8px] font-black uppercase bg-green-500/10 text-green-600 border-none">Acumulado</Badge>
                </div>
                <p className="text-[9px] text-green-600/60 uppercase font-bold mt-1">Cliques acumulados no WhatsApp</p>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem] bg-primary/5 border border-primary/10 col-span-2 lg:col-span-4">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-primary">Seu link de coleta</p><HelpTip text="Totais acumulados de aberturas e envios. Os envios podem incluir registros anteriores ao início da contagem de aberturas. Só conta aberturas feitas depois que este recurso entrou no ar; a sua própria visita e a pré-visualização do WhatsApp não entram." /></div>
                <Link2 className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
                  <div><div className="text-2xl font-black">{business?.collectionViewCount || 0}</div><p className="text-[9px] text-muted-foreground uppercase font-bold">Aberturas</p></div>
                  <div><div className="text-2xl font-black">{business?.testimonialsCount || 0}</div><p className="text-[9px] text-muted-foreground uppercase font-bold">Avaliações recebidas</p></div>
                  <div><div className="text-2xl font-black text-primary">{openings ? Math.round((received / openings) * 100) : '—'}</div><p className="text-[9px] text-muted-foreground uppercase font-bold">Envios por 100 aberturas</p></div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm overflow-hidden rounded-[1.5rem] bg-primary/5 border border-primary/10 col-span-2 lg:col-span-4">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0 px-4 md:px-6">
                <div className="flex items-center gap-1.5"><p className="text-[10px] font-black uppercase tracking-widest text-primary">Antes e depois no Google</p><HelpTip text="Informe uma vez a nota e a quantidade de avaliações que você tinha no Google ao começar a usar o Proova. A nota de hoje vem direto do Google. Assim você vê a evolução real." /></div>
                <TrendingUp className="w-4 h-4 text-primary" />
              </CardHeader>
              <CardContent className="px-4 md:px-6 pb-4">
                {baseline ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div><p className="text-[9px] text-muted-foreground uppercase font-bold">Nota no Google</p><div className="text-2xl font-black">{baseline.googleRating?.toString().replace('.', ',')} <span className="text-muted-foreground">→</span> <span className="text-primary">{googleNow ? googleNow.rating.toString().replace('.', ',') : '—'}</span></div></div>
                    <div><p className="text-[9px] text-muted-foreground uppercase font-bold">Avaliações no Google</p><div className="text-2xl font-black">{baseline.googleReviewCount} <span className="text-muted-foreground">→</span> <span className="text-primary">{googleNow ? googleNow.count : '—'}</span>{googleNow && <span className="ml-2 text-xs font-black text-green-600">{googleNow.count - baseline.googleReviewCount >= 0 ? '+' : ''}{googleNow.count - baseline.googleReviewCount}</span>}</div></div>
                    <p className="col-span-2 text-[10px] text-muted-foreground font-medium">Ponto de partida informado por você. Hoje: dados do Google (atualizam a cada poucas horas). {!business.googlePlaceId && 'Vincule sua empresa em Configurações para ver o valor atual.'}</p>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                    {person?.baseline && !person?.googleBaselines?.[business.id] && <p className="text-xs sm:max-w-40">Registro antigo da conta sem empresa identificada. Confirme a nota {person.baseline.googleRating} e as {person.baseline.googleReviewCount} avaliações antes de preencher.</p>}
                    <div className="flex-1"><p className="text-[9px] text-muted-foreground uppercase font-bold mb-1">Nota atual no Google</p><Input inputMode="decimal" placeholder="Ex.: 4,3" value={blRating} onChange={(e) => setBlRating(e.target.value)} className="h-11 rounded-xl" /></div>
                    <div className="flex-1"><p className="text-[9px] text-muted-foreground uppercase font-bold mb-1">Nº de avaliações no Google</p><Input inputMode="numeric" placeholder="Ex.: 37" value={blCount} onChange={(e) => setBlCount(e.target.value)} className="h-11 rounded-xl" /></div>
                    <Button onClick={saveBaseline} className="h-11 rounded-xl font-black uppercase text-[10px] tracking-widest">Salvar ponto de partida</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <Card className="border-none shadow-xl rounded-[2rem] overflow-hidden">
             <CardHeader data-tour="m-charts" className="p-6 pb-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Aprovados por dia ({period === 'all' ? 'últimos 30 dias' : `${period} dias`})</CardTitle>
             </CardHeader>
             <CardContent className="p-6 h-[300px]">
                <ChartContainer config={chartConfig} className="h-full w-full">
                   <BarChart data={stats.chartData}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.1} />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700 }} dy={10} />
                      <YAxis hide />
                      <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                      <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={20} />
                   </BarChart>
                </ChartContainer>
             </CardContent>
          </Card>

          <Card className="border-none shadow-xl rounded-[2rem] overflow-hidden">
             <CardHeader className="p-6 pb-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Qualidade do Feedback</CardTitle>
             </CardHeader>
             <CardContent className="p-6 h-[300px] flex items-center justify-center relative">
                {stats.pieData.length === 0 ? (
                  <p className="text-xs font-bold text-muted-foreground text-center">Ainda não há depoimentos neste período.</p>
                ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {stats.pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <ChartTooltip />
                  </PieChart>
                </ResponsiveContainer>
                )}
                {stats.pieData.length > 0 && (
                <div className="absolute flex flex-col items-center pointer-events-none">
                   <p className="text-2xl font-black">{stats.avgRating}</p>
                   <p className="text-[8px] font-bold uppercase opacity-40">Score</p>
                </div>
                )}
             </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
