'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { LogOut, Lock, ArrowRight, Headphones, Loader2, ShieldCheck } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { dashboardEntry } from '@/lib/dashboard-entry';
import { chosenRoute } from '@/components/founders';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { upgradePilotWithGoogle } from '@/lib/pilot';
import { isGoogleCancel, isInAppBrowser, postLoginPath } from '@/lib/google-auth';
import { toast } from '@/hooks/use-toast';
import { useUser, useFirestore, useDoc } from '@/firebase';
import { lockReason } from '@/lib/trial';
import { Button } from '@/components/ui/button';
import { LoadingScreen } from '@/components/loading-screen';
import { Skeleton } from '@/components/ui/skeleton';

/** Áreas do app que exigem plano ativo ou teste em andamento. Páginas públicas, /pricing, /support, /login etc. ficam livres. */
const LOCKED = ['/dash', '/metrics', '/settings', '/ppeditor', '/private', '/social-cards', '/widgets', '/widgetconfig'];

const COPY = {
  no_plan: {
    title: 'Nenhum plano ativo',
    text: 'Seu cadastro está salvo. Escolha um plano para começar a usar o Proova AI. O acesso será liberado após a confirmação do pagamento.',
  },
  trial_ended: {
    title: 'Seu teste terminou',
    text: 'Sem um plano ativo, o painel, o seu link de coleta, a página pública e o widget estão fora do ar. Seus depoimentos e configurações estão salvos e tudo volta na hora depois da assinatura.',
  },
  pilot_ended: {
    title: 'Seu piloto de 5 minutos terminou',
    text: 'O Proova AI é uma ferramenta 100% paga. Para continuar, escolha um plano.',
  },
  expired: {
    title: 'Seu plano não está ativo',
    text: 'Sem um plano ativo, o painel, o seu link de coleta, a página pública e o widget estão fora do ar. Seus depoimentos e configurações estão salvos e tudo volta na hora depois da assinatura.',
  },
} as const;

/**
 * Sem plano pago ativo, o dono não usa o painel: conta nova (nunca assinou), teste antigo vencido
 * ou plano cancelado/reembolsado. Os dados ficam salvos; as páginas públicas também saem do ar.
 */
export function TrialGate({children}: {children: React.ReactNode}) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const { user } = useUser();
  const db = useFirestore();
  const ref = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data, loading } = useDoc(ref);
  const u = user && data?.id === user.uid ? data : null;
  const ownerPage = /^\/(dash|settings)(\/|$)/.test(pathname);
  const needsPlan = ownerPage && pathname !== '/dash' && !!u && !loading && lockReason(u) === 'no_plan';
  useEffect(() => {
    if (needsPlan) router.replace(chosenRoute('/pricing'));
  }, [needsPlan, router]);

  // Piloto: relógio para travar a tela no instante em que os 5 minutos acabam.
  const [, setTick] = useState(0);
  const isPilot = u?.membershipStatus === 'pilot';
  useEffect(() => {
    if (!isPilot) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [isPilot]);

  // Google já vinculado mas o servidor ainda não tirou a conta do modo piloto (falha de rede no passo final): conclui sozinho.
  const pilotNeedsConvert = isPilot && !!user && !user.isAnonymous;
  useEffect(() => {
    if (!pilotNeedsConvert || !user) return;
    user.getIdToken(true).then((t: string) => fetch('/api/pilot/convert', { method: 'POST', headers: { Authorization: `Bearer ${t}` } })).catch(() => {});
  }, [pilotNeedsConvert, user]);

  // Não montar o painel nem o tour de Configurações sem confirmar acesso.
  if (ownerPage && user && !loading && !u) return <PendingProfile key={user.uid} />;
  if (needsPlan || (ownerPage && (user === undefined || (user && (loading || pilotNeedsConvert))))) {
    return <LoadingScreen />;
  }
  if (!u) return <>{children}</>;
  if (pilotNeedsConvert) return <>{children}</>;
  if (isPilot && user?.isAnonymous) {
    // Piloto acabou: trava qualquer tela (menos os textos legais). Piloto ativo: só a tela de planos exige conta real.
    const ended = lockReason(u) === 'pilot_ended';
    const legal = pathname.startsWith('/terms') || pathname.startsWith('/privacy');
    if (!legal && (ended || pathname.startsWith('/pricing'))) return <PilotUpgradeScreen ended={ended} />;
    return <>{children}</>;
  }
  // Convidado da equipe abrindo o Inbox de outra conta: o acesso é decidido pelas regras do banco, não pelo plano dele.
  try { const o = new URLSearchParams(window.location.search).get('business'); if (pathname.startsWith('/private') && o) return <>{children}</>; } catch { /* ignore */ }
  if (!LOCKED.some((p) => pathname === p || pathname.startsWith(p + '/'))) return <>{children}</>;
  const reason = lockReason(u);
  if (!reason) return <>{children}</>;
  const copy = COPY[reason];
  if (pathname === '/dash' && reason === 'no_plan') return <NoPlanGate email={u.email} />;
  return <GateScreen copy={copy} email={u.email} pathname={pathname} />;
}

// Um perfil ausente também pode indicar uma falha de leitura. Ofereça uma saída
// sem piscar um aviso no primeiro render da assinatura do Firestore.
function PendingProfile() {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 10000);
    return () => clearTimeout(timer);
  }, []);

  if (!delayed) return <LoadingScreen />;
  return (
    <div role="alert" className="grid min-h-screen place-content-center gap-4 p-6 text-center">
      <p>Ainda não foi possível acessar seu perfil.</p>
      <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
      <Link className="underline" href="/pricing">Ver planos</Link>
    </div>
  );
}

/**
 * Conta anônima do piloto: o Proova AI é 100% pago, então para seguir é preciso virar conta real (Google) e assinar.
 * Depois de vincular o Google a conta vai para /pricing, onde segue o fluxo de sempre (plano, pagamento, ativação pelo servidor).
 */
function PilotUpgradeScreen({ ended }: { ended: boolean }) {
  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const upgrade = async () => {
    if (!auth || !db || busy) return;
    if (isInAppBrowser()) {
      toast({ title: 'Abra no Chrome ou Safari', description: 'O Google não deixa entrar por dentro do Instagram/TikTok. Toque nos 3 pontos e escolha "Abrir no navegador".' });
      return;
    }
    setBusy(true);
    try {
      const { existing } = await upgradePilotWithGoogle(auth);
      if (existing && auth.currentUser) {
        const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        router.replace(await postLoginPath(db, auth.currentUser, false, snap.data()));
        toast({ title: 'Bem-vindo de volta!', description: 'Você entrou na sua conta existente.' });
      } else {
        toast({ title: 'Conta criada!', description: 'Agora escolha seu plano para continuar.' });
        router.replace('/pricing');
      }
    } catch (e: any) {
      if (!isGoogleCancel(e)) toast({ variant: 'destructive', title: 'Não foi possível continuar', description: e?.message || 'Tente novamente.' });
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-md p-6 overflow-y-auto">
      <div className="w-full max-w-md text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-3xl bg-primary/10 text-primary flex items-center justify-center"><Lock className="w-8 h-8" /></div>
        <div className="space-y-3">
          <h1 className="text-2xl md:text-3xl font-black font-headline tracking-tight">{ended ? 'Seu piloto de 5 minutos terminou' : 'Para assinar, crie sua conta'}</h1>
          <p className="text-sm text-muted-foreground font-medium leading-relaxed">
            O Proova AI é uma <strong className="text-foreground">ferramenta 100% paga</strong>, com garantia de 7 dias. O piloto foi só uma demonstração rápida.
            Para continuar, crie sua conta com o Google, escolha um plano e conclua o pagamento. O seu painel abre assim que o pagamento for confirmado.
          </p>
        </div>
        <div className="space-y-3">
          <Button onClick={upgrade} disabled={busy} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest gap-3">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09zM12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23zM5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62zM12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            Continuar com Google
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground font-bold"><ShieldCheck className="w-3.5 h-3.5" /> Garantia de 7 dias com reembolso integral.</p>
          <div className="flex items-center justify-center gap-4 pt-1">
            {!ended && <button type="button" onClick={() => router.push('/dash')} className="text-xs font-bold text-muted-foreground hover:text-primary">Voltar ao piloto</button>}
            <button type="button" onClick={() => auth && signOut(auth).then(() => router.replace('/login'))} className="text-xs font-bold text-muted-foreground hover:text-destructive">Sair</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Chegou do pagamento (?pago=1 ou clicou no checkout há pouco)? Então espera o webhook em vez de mostrar o bloqueio. */
function usePaying(pathname: string) {
  const [paying, setPaying] = useState(() => typeof window !== 'undefined' && dashboardEntry(window.location.search) === 'payment');
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const entry = dashboardEntry(window.location.search);
    let flag = entry === 'payment';
    try {
      const ts = Number(sessionStorage.getItem('proova_checkout') || 0);
      flag = flag || (entry !== 'plans' && !!ts && Date.now() - ts < 2 * 3600_000);
    } catch { /* ignore */ }
    setPaying(flag);
    if (!flag) return;
    const t = setTimeout(() => setWaited(true), 60_000);
    return () => clearTimeout(t);
  }, [pathname]);
  return { paying, waited };
}

function GateScreen({ copy, email, pathname }: { copy: { title: string; text: string }; email?: string; pathname: string }) {
  const { paying, waited } = usePaying(pathname);
  const auth = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setLogoutFailed(false);
    try {
      await signOut(auth);
      router.replace('/login');
    } catch {
      setSigningOut(false);
      setLogoutFailed(true);
    }
  }

  if (paying && !waited) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-md p-6">
        <div className="w-full max-w-md space-y-6 text-center" role="status" aria-live="polite">
          <Skeleton className="mx-auto h-16 w-16 rounded-3xl" />
          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-black font-headline tracking-tight">Confirmando seu pagamento…</h1>
            <p className="text-sm text-muted-foreground font-medium">Isso leva alguns segundos. Seu painel abre sozinho assim que o pagamento for confirmado.</p>
          </div>
          <div className="space-y-3"><Skeleton className="h-14 w-full rounded-2xl" /><Skeleton className="h-4 w-3/4 mx-auto" /></div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-md p-6 overflow-y-auto">
      <div className="w-full max-w-md text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-3xl bg-primary/10 text-primary flex items-center justify-center"><Lock className="w-8 h-8" /></div>
        <div className="space-y-2">
          <h1 className="text-2xl md:text-3xl font-black font-headline tracking-tight">{copy.title}</h1>
          <p className="text-sm text-muted-foreground font-medium leading-relaxed">{paying && waited ? 'Ainda não recebemos a confirmação. Se você pagou com outro e-mail ou o painel não abriu, fale com o suporte e liberamos para você.' : copy.text}</p>
        </div>
        <div className="space-y-3">
          <Link href="/pricing" className="block">
            <Button className="w-full h-14 rounded-2xl font-black uppercase tracking-widest gap-2">Escolher meu plano <ArrowRight className="w-4 h-4" /></Button>
          </Link>
          <p className="text-[11px] text-muted-foreground font-bold">Garantia de 7 dias com reembolso integral. Pague com o e-mail desta conta ({email || 'o e-mail do cadastro'}) para ativar na hora.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 text-xs font-bold text-muted-foreground">
            <Link href="/support" className="inline-flex min-h-11 items-center gap-2 hover:text-primary">
              <Headphones className="h-4 w-4" aria-hidden="true" /> Falar com o suporte
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex min-h-11 items-center gap-2 rounded-md hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? 'Saindo…' : 'Sair da conta'}
            </button>
          </div>
          {logoutFailed && <p role="alert" className="text-xs text-muted-foreground">Não foi possível sair. Tente novamente.</p>}
        </div>
      </div>
    </div>
  );
}

/** A seta de voltar não é um retorno da Cakto. Nenhuma URL libera o painel pago. */
function NoPlanGate({email}: {email?: string}) {
  const router = useRouter();
  const params = useSearchParams();
  const entry = dashboardEntry(params.toString());
  useEffect(() => {
    if (entry !== 'plans' && entry !== 'payment') router.replace(chosenRoute('/pricing'));
  }, [entry, router]);
  if (entry === 'plans' || entry === 'payment') return <GateScreen key={entry} copy={COPY.no_plan} email={email} pathname="/dash" />;
  return <LoadingScreen />;
}
