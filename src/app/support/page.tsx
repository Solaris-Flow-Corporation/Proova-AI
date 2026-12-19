'use client';

import { AppSideMenu } from '@/components/app-menu';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  Send,
  Loader2,
  CheckCheck,
  Bot,
  Headphones,
  XCircle,
  AlertTriangle,
  ChevronDown,
  Clock,
  Info,
  Sparkles,
  BellRing,
  CircleHelp,
  MessageCircleQuestion,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useUser, useFirestore, useCollection, useDoc, useAuth } from '@/firebase';
import { 
  collection, 
  addDoc, 
  serverTimestamp, 
  query, 
  orderBy, 
  limit, 
  doc, 
  where, 
  Timestamp, 
  getDocs, 
  deleteDoc, 
  writeBatch,
  updateDoc 
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import { useTheme } from 'next-themes';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from '@/components/ui/sheet';
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getConsultantResponse, matchConsultantKey } from '@/lib/consultant-rules';
import { supportAiAction } from '@/ai/flows/support-ai-flow';
import { ppPlanOf } from '@/lib/pp-plans';
import { toast } from '@/hooks/use-toast';
import { PageSkeleton } from '@/components/page-skeleton';
import { registerDevice } from '@/lib/push-devices-client';
import { getPushToken, isPushOff, setPushOff } from '@/lib/push-client';
import { OnboardingTour, type TourStep } from '@/components/onboarding-tour';
import { usePageTour } from '@/hooks/use-page-tour';
import { formatMessage } from '@/components/support/format-message';
import { SupportInfoPanel, SUPPORT_TOPICS } from '@/components/support/support-info-panel';

export default function SupportPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isCreatingTicket, setIsCreatingTicket] = useState(false);
  const [isEndingChat, setIsEndingChat] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [localMessages, setLocalMessages] = useState<any[]>([]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [dismissedOffers, setDismissedOffers] = useState<string[]>([]);
  const [showJump, setShowJump] = useState(false);
  const [pushState, setPushState] = useState<'hidden' | 'ask' | 'busy'>('hidden');
  const listRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data: userData, loading: userDataLoading } = useDoc(userDocRef);
  const tour = usePageTour(userDocRef, userData, 'supportTourDone');
  const tourSteps: TourStep[] = useMemo(() => {
    const desktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    return [
      { title: 'Suporte Proova AI 🎧', text: 'Aqui você tira dúvidas na hora com o assistente e, se precisar, fala com um atendente de verdade. Veja como funciona.' },
      { target: 's-chips', title: 'Atalhos rápidos', text: 'Toque em um tópico (Coleta, Críticas, Página, IA e Google, Planos) ou em "Menu" para a resposta imediata.' },
      { title: 'Outro', text: 'Não achou seu assunto? Toque em "Outro" para escrever. A IA responde e, se precisar de uma pessoa, abre um chamado para você.' },
      desktop
        ? { target: 's-info', title: 'Seu atendimento', text: 'Mostra seu plano, o protocolo do ticket (com botão de copiar), o andamento e a opção de encerrar o atendimento.' }
        : { target: 's-info-btn', title: 'Ticket e tópicos', text: 'Toque no "i" para ver o protocolo do ticket, o andamento do atendimento e encerrar a conversa.' },
    ] as TourStep[];
  }, []);

  const supportTicketQuery = useMemo(() => {
    if (!db || !user) return null;
    return query(collection(db, 'support_tickets'), where('userId', '==', user.uid), limit(1));
  }, [db, user]);

  const { data: activeTickets } = useCollection(supportTicketQuery);
  const activeTicket = activeTickets?.[0] as any;
  const isHumanSupportPresent = activeTicket?.isSupportInChat === true;
  const isSupportTyping = activeTicket?.isSupportTyping === true;

  const messagesQuery = useMemo(() => {
    if (!db || !user) return null;
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return query(
      collection(db, 'users', user.uid, 'support_messages'),
      where('createdAt', '>=', Timestamp.fromDate(twentyFourHoursAgo)),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
  }, [db, user]);

  const { data: remoteMessages, loading: messagesLoading } = useCollection(messagesQuery);

  useEffect(() => {
    if (user) {
      const cacheKey = `proova_support_v1_${user.uid}`;
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          const now = Date.now();
          const validMessages = parsed.filter((m: any) => {
            const time = m.createdAt?.seconds ? m.createdAt.seconds * 1000 : (m.createdAt || Date.now());
            return (now - Number(time)) < (24 * 60 * 60 * 1000);
          });
          setLocalMessages(validMessages);
        } catch (e) {
          console.error("Erro no cache:", e);
        }
      }
    }
  }, [user]);

  useEffect(() => {
    if (remoteMessages && user) {
      setLocalMessages(remoteMessages);
      localStorage.setItem(`proova_support_v1_${user.uid}`, JSON.stringify(remoteMessages));
    } else if (remoteMessages?.length === 0) {
      setLocalMessages([]);
      localStorage.removeItem(`proova_support_v1_${user?.uid}`);
    }
  }, [remoteMessages, user]);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [user, authLoading, router]);

  const scrollToBottom = (smooth = true) => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  };

  // Acompanha a conversa só se a pessoa já estiver perto do fim; senão mostra o botão "novas mensagens".
  useEffect(() => {
    const last = localMessages[localMessages.length - 1];
    if (nearBottomRef.current || last?.sender === 'user') { scrollToBottom(); setShowJump(false); }
    else setShowJump(true);
  }, [localMessages, isAiThinking, isSupportTyping]);

  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    nearBottomRef.current = near;
    if (near) setShowJump(false);
  };

  // Avisos push: se já autorizado, só renova o token; se ainda não, oferece ativar (uma faixa discreta).
  const sendTokenToServer = async (token: string) => {
    if (!db || !user) return;
    await registerDevice(db, user.uid, token);
  };
  useEffect(() => {
    if (!user || typeof window === 'undefined' || !('Notification' in window) || !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return;
    if (Notification.permission === 'granted') {
      if (!isPushOff(user.uid)) getPushToken().then(sendTokenToServer).catch(() => {});
    } else if (Notification.permission === 'default') {
      try { if (localStorage.getItem('proova_push_dismissed') === '1') return; } catch {}
      setPushState('ask');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const enablePush = async () => {
    setPushState('busy');
    try {
      await sendTokenToServer(await getPushToken());
      setPushOff(user!.uid, false);
      setPushState('hidden');
      toast({ title: 'Avisos ativados', description: 'Você será notificado quando o atendente entrar no chat.' });
    } catch (e: any) {
      setPushState('hidden');
      toast({ variant: 'destructive', title: 'Não foi possível ativar', description: e?.message || 'Tente novamente.' });
    }
  };
  const dismissPush = () => {
    setPushState('hidden');
    try { localStorage.setItem('proova_push_dismissed', '1'); } catch {}
  };

  const handleTyping = () => {
    if (!activeTicket || !db) return;
    if (!activeTicket.isUserTyping) {
      updateDoc(doc(db, 'support_tickets', activeTicket.id), { isUserTyping: true });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      updateDoc(doc(db, 'support_tickets', activeTicket.id), { isUserTyping: false });
    }, 3000);
  };

  const handleCreateSupportTicket = async (aiReason?: string) => {
    if (!user || !db || !userData || activeTicket) return; // já existe ticket aberto: não duplica
    setIsCreatingTicket(true);
    try {
      const ticketRef = await addDoc(collection(db, 'support_tickets'), {
        userId: user.uid,
        userName: userData.name || 'Usuário Proova',
        membershipStatus: userData.membershipStatus || 'base',
        createdAt: serverTimestamp(),
        status: 'open',
        isSupportInChat: false,
        isUserTyping: false,
        isSupportTyping: false,
        ...(aiReason ? { aiReason } : {}),
      });
      const plan = ppPlanOf(userData.membershipStatus);
      const planMessage = plan === 'pro' ? "Você está na **fila prioritária**." : (plan === 'premium' ? "Você está na **fila de espera** para o suporte." : "Aguarde até **2 horas** em horário comercial para obter sua resposta.");
      // Avisa os admins (e-mail + push). Falha aqui não afeta o ticket.
      auth?.currentUser?.getIdToken().then((tk) => fetch('/api/support-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
        body: JSON.stringify({ ticketId: ticketRef.id }),
      })).catch((e) => console.error('[support-alert]', e));
      const finalBotMsg = `Seu ticket foi criado com sucesso! 🎟️\nProtocolo: **${ticketRef.id}**\n\n${planMessage}`;
      await addDoc(collection(db, 'users', user.uid, 'support_messages'), {
        text: finalBotMsg,
        sender: 'support',
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.error(err);
    } finally {
      setIsCreatingTicket(false);
    }
  };

  const handleFinalCleanup = async () => {
    if (!user || !db || isEndingChat) return;
    setIsEndingChat(true);
    try {
      const batch = writeBatch(db);
      const messagesRef = collection(db, 'users', user.uid, 'support_messages');
      const messagesSnap = await getDocs(messagesRef);
      messagesSnap.forEach(docSnap => batch.delete(docSnap.ref));
      const ticketsRef = collection(db, 'support_tickets');
      const ticketsSnap = await getDocs(query(ticketsRef, where('userId', '==', user.uid)));
      ticketsSnap.forEach(docSnap => batch.delete(docSnap.ref));
      await batch.commit();
      localStorage.removeItem(`proova_support_v1_${user.uid}`);
      setLocalMessages([]);
      setComposerOpen(false);
      setMessage('');
      setDismissedOffers([]);
      setIsInfoOpen(false);
      setIsConfirmOpen(false);
      toast({ title: "Atendimento Encerrado" });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao encerrar" });
    } finally {
      setIsEndingChat(false);
    }
  };

  /** `raw` é o que o motor entende (ex.: chave do assunto); `shown` é o que aparece no balão do usuário (o nome do assunto, nunca um número). */
  const sendText = async (raw: string, fromInput = false, shown?: string) => {
    const userMsg = raw.trim();
    if (!userMsg || !user || !db || isSending || isEndingChat) return;
    setIsSending(true);
    if (fromInput) setMessage('');
    if (activeTicket) {
      updateDoc(doc(db, 'support_tickets', activeTicket.id), { isUserTyping: false });
    }
    try {
      await addDoc(collection(db, 'users', user.uid, 'support_messages'), {
        text: shown || userMsg,
        sender: 'user',
        createdAt: serverTimestamp()
      });
      if (isHumanSupportPresent) {
        setIsSending(false);
        return;
      }
      // "sim" só confirma o encerramento se a última resposta do consultor foi o pedido de confirmação.
      const lastBot = [...localMessages].reverse().find((m: any) => m.sender === 'support');
      const wantsClose = /^sim$/i.test(userMsg) && String(lastBot?.text || '').includes('Confirmação de Encerramento');
      if (wantsClose) {
        setIsSending(false);
        await handleFinalCleanup();
        return;
      }
      setIsAiThinking(true);
      try {
        const key = matchConsultantKey(userMsg);
        const firstName = userData?.name?.split(' ')[0] || 'Parceiro';
        const isTopic = !fromInput || userMsg.length <= 2;
        let botResponse = '';
        let openTicket = false;
        let offerTicket = false;
        let reason: string | undefined;
        if (key === '6' && isTopic) {
          botResponse = activeTicket
            ? `Você já tem um atendimento aberto (protocolo **${activeTicket.id}**). Escreva sua dúvida aqui que o consultor responde. 🎧\n\n*Quer ver outro assunto? Escolha uma das opções abaixo.*`
            : getConsultantResponse(userMsg, firstName);
          openTicket = !activeTicket;
        } else if (isTopic && key) {
          botResponse = getConsultantResponse(userMsg, firstName);
        } else {
          const tk = await auth?.currentUser?.getIdToken();
          const history = localMessages.slice(-8).map((m: any) => ({ sender: m.sender === 'user' ? 'user' as const : 'support' as const, text: String(m.text || '') }));
          const r = tk ? await supportAiAction(tk, { message: userMsg, history, userName: firstName, plan: membershipLabel }) : null;
          if (r && r.ok) {
            botResponse = r.response;
            // Só oferece o chamado quando a IA diz que não consegue resolver.
            offerTicket = r.needsHuman && !activeTicket;
            reason = r.reason;
          } else {
            botResponse = (r && !r.ok ? r.error : 'Não consegui responder agora.');
            offerTicket = !activeTicket;
          }
        }
        await addDoc(collection(db, 'users', user.uid, 'support_messages'), {
          text: botResponse,
          sender: 'support',
          createdAt: serverTimestamp(),
          ...(offerTicket ? { offerTicket: true, offerReason: (reason || '').slice(0, 300) } : {}),
        });
        if (openTicket) await handleCreateSupportTicket(reason);
      } catch (e) {
        console.error(e);
      } finally {
        setIsAiThinking(false);
        setIsSending(false);
      }
    } catch (err) {
      console.error(err);
      setIsSending(false);
      setIsAiThinking(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    sendText(message, true);
  };

  const membershipLabel = useMemo(() => {
    const status = userData?.membershipStatus;
    if (status === 'enterprise') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'EM TESTE';
    if (status === 'expired') return 'EXPIRADO';
    return 'SEM PLANO';
  }, [userData]);

  const plan = ppPlanOf(userData?.membershipStatus);
  const firstName = userData?.name?.split(' ')[0] || 'Parceiro';

  const tsToDate = (t: any): Date | null => {
    if (!t) return null;
    if (typeof t.toDate === 'function') return t.toDate();
    if (typeof t.seconds === 'number') return new Date(t.seconds * 1000);
    const d = new Date(t);
    return isNaN(d.getTime()) ? null : d;
  };
  const dayLabel = (d: Date) => {
    const today = new Date();
    const y = new Date(); y.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Hoje';
    if (d.toDateString() === y.toDateString()) return 'Ontem';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };
  const timeLabel = (t: any) => {
    const d = tsToDate(t);
    return d ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'enviando';
  };

  const chatMode: 'human' | 'waiting' | 'bot' = isHumanSupportPresent ? 'human' : activeTicket ? 'waiting' : 'bot';
  const statusText = chatMode === 'human' ? 'Atendente online no chat' : chatMode === 'waiting' ? 'Aguardando atendente' : 'Assistente automático · resposta imediata';

  const showComposer = composerOpen || !!activeTicket || isHumanSupportPresent || localMessages.some((m: any) => m.sender === 'user' && m.text === 'Outro');

  const quickChips = [
    { key: '0', label: 'Menu' },
    ...SUPPORT_TOPICS.map((t) => ({ key: t.key, label: t.label })),
    ...(showComposer ? [] : [{ key: 'other', label: 'Outro' }]),
    ...(activeTicket ? [] : [{ key: '6', label: 'Atendente' }]),
  ];

  const openOther = async () => {
    setIsInfoOpen(false);
    setComposerOpen(true);
    if (!user || !db || showComposer) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'support_messages'), { text: 'Outro', sender: 'user', createdAt: serverTimestamp() });
      await addDoc(collection(db, 'users', user.uid, 'support_messages'), {
        text: 'Claro! Escreva sua dúvida aqui embaixo. Eu respondo na hora e, se precisar de uma pessoa da equipe, abro um chamado para você. 💬',
        sender: 'support', createdAt: serverTimestamp(),
      });
    } catch (e) { console.error(e); }
  };
  const TOPIC_SHOWN: Record<string, string> = { '0': 'Menu principal', '6': 'Falar com atendente', ...Object.fromEntries(SUPPORT_TOPICS.map((t) => [t.key, t.label])) };
  const onTopic = (key: string) => { if (key === 'other') return openOther(); setIsInfoOpen(false); sendText(key, false, TOPIC_SHOWN[key]); };
  // Abre a confirmação só depois que a gaveta fecha: dois diálogos trocando ao mesmo tempo podem deixar a tela sem resposta ao toque.
  const onEnd = () => { setIsInfoOpen(false); setTimeout(() => setIsConfirmOpen(true), 300); };

  // Rede de segurança: se nenhum diálogo estiver aberto, a página nunca deve ficar bloqueada ao toque.
  useEffect(() => {
    if (isInfoOpen || isConfirmOpen) return;
    const t = setTimeout(() => {
      if (document.body.style.pointerEvents === 'none') document.body.style.pointerEvents = '';
    }, 400);
    return () => clearTimeout(t);
  }, [isInfoOpen, isConfirmOpen]);

  const infoPanel = (
    <SupportInfoPanel
      plan={plan}
      planLabel={membershipLabel}
      ticket={activeTicket || null}
      isHumanPresent={isHumanSupportPresent}
      busy={isSending || isCreatingTicket || isEndingChat}
      onTopic={onTopic}
      onEnd={onEnd}
    />
  );

  const dots = (cls: string) => (
    <span className="flex gap-1 items-center">
      {[0, 1, 2].map((i) => <span key={i} className={cn('w-1.5 h-1.5 rounded-full animate-bounce', cls)} style={{ animationDelay: `${i * 0.15}s` }} />)}
    </span>
  );

  if (authLoading || userDataLoading || (user && !userData)) {
    return <PageSkeleton />;
  }

  return (
    <div className="h-[calc(100dvh-76px-env(safe-area-inset-bottom))] flex flex-col font-body text-foreground overflow-hidden bg-muted/30">


      <main className="flex-1 min-h-0">
        <div className="h-full max-w-7xl mx-auto lg:p-6 lg:gap-6 flex">
          <aside data-tour="s-info" className="hidden lg:block w-[340px] shrink-0 overflow-y-auto">{infoPanel}</aside>

          <section className="flex-1 min-w-0 flex flex-col bg-surface lg:border lg:rounded-3xl lg:shadow-xl overflow-hidden">
            {/* Cabeçalho do chat */}
            <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 border-b shrink-0">
              <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center shrink-0', chatMode === 'human' ? 'bg-primary text-white' : 'bg-primary/10 text-primary')}>
                {chatMode === 'bot' ? <Bot className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-sm font-black uppercase tracking-tight truncate">{chatMode === 'human' ? 'Atendente' : 'Suporte'}</h1>
                <div className="flex items-center gap-1.5">
                  <span className={cn('h-1.5 w-1.5 rounded-full', chatMode === 'human' ? 'bg-green-500 animate-pulse' : chatMode === 'waiting' ? 'bg-amber-500 animate-pulse' : 'bg-primary/60')} />
                  <span className="text-[11px] font-medium text-muted-foreground truncate">{statusText}</span>
                </div>
              </div>
              <ThemeToggle className="flex shrink-0 border-none bg-transparent shadow-none hover:bg-transparent" />
              <Button data-tour="s-info-btn" type="button" variant="outline" size="icon" className="lg:hidden h-9 w-9 rounded-xl shrink-0 border-none bg-transparent text-muted-foreground" onClick={() => setIsInfoOpen(true)} aria-label="Ver ticket e tópicos">
                <Info className="w-4 h-4" />
              </Button>
            </div>

            {pushState !== 'hidden' && (
              <div className="flex items-center gap-2 px-4 py-2 bg-primary/5 border-b text-xs font-medium shrink-0">
                <BellRing className="w-4 h-4 text-primary shrink-0" />
                <span className="flex-1 min-w-0">Quer ser avisado no celular quando o atendente responder?</span>
                <Button type="button" size="sm" className="h-7 rounded-lg text-[11px] font-black" onClick={enablePush} disabled={pushState === 'busy'}>
                  {pushState === 'busy' ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Ativar'}
                </Button>
                <button type="button" onClick={dismissPush} className="text-muted-foreground hover:text-foreground p-1" aria-label="Agora não"><XCircle className="w-4 h-4" /></button>
              </div>
            )}

            {/* Mensagens */}
            <div className="relative flex-1 min-h-0">
              <div ref={listRef} onScroll={onListScroll} className="h-full overflow-y-auto overscroll-contain px-3 sm:px-6 py-5 space-y-1">
                {localMessages.length === 0 && (
                  <div className="max-w-xl mx-auto py-4 space-y-5 animate-in fade-in duration-500">
                    <div className="text-center space-y-2">
                      <div className="mx-auto h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><Sparkles className="w-5 h-5" /></div>
                      <h2 className="text-base font-black tracking-tight">Olá, {firstName}! Como podemos ajudar?</h2>
                      <p className="text-xs text-muted-foreground font-medium">Escolha uma opção abaixo.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {SUPPORT_TOPICS.map((t) => (
                        <button key={t.key} type="button" disabled={isSending} onClick={() => sendText(t.key, false, t.label)}
                          className="flex items-center gap-2 text-left rounded-xl border bg-muted/20 hover:bg-primary/5 hover:border-primary/30 transition-colors p-2.5 disabled:opacity-50">
                          <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0"><t.icon className="w-4 h-4" /></span>
                          <span className="min-w-0">
                            <span className="block text-xs font-black truncate">{t.label}</span>
                            <span className="hidden sm:block text-[10px] text-muted-foreground font-medium truncate">{t.hint}</span>
                          </span>
                        </button>
                      ))}
                      <button type="button" disabled={isSending} onClick={openOther}
                        className="col-span-2 flex items-center gap-2 text-left rounded-xl border bg-muted/20 hover:bg-primary/5 hover:border-primary/30 transition-colors p-2.5 disabled:opacity-50">
                        <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0"><MessageCircleQuestion className="w-4 h-4" /></span>
                        <span className="min-w-0">
                          <span className="block text-xs font-black truncate">Outro</span>
                          <span className="block text-[10px] text-muted-foreground font-medium truncate">Escreva sua dúvida e a IA responde</span>
                        </span>
                      </button>
                      {!activeTicket && (
                        <button type="button" disabled={isSending} onClick={() => sendText('6', false, 'Falar com atendente')}
                          className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-primary text-white font-black text-xs p-2.5 hover:bg-primary/90 disabled:opacity-50">
                          <Headphones className="w-4 h-4" /> Falar com atendente
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {localMessages.map((msg: any, idx: number) => {
                  const mine = msg.sender === 'user';
                  const d = tsToDate(msg.createdAt);
                  const prev = localMessages[idx - 1];
                  const pd = prev ? tsToDate(prev.createdAt) : null;
                  const newDay = d && (!pd || pd.toDateString() !== d.toDateString());
                  const grouped = prev && prev.sender === msg.sender && !newDay;
                  const next = localMessages[idx + 1];
                  const lastOfGroup = !next || next.sender !== msg.sender;
                  return (
                    <div key={msg.id || idx}>
                      {newDay && d && (
                        <div className="flex justify-center py-3">
                          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground bg-muted/50 rounded-full px-3 py-1">{dayLabel(d)}</span>
                        </div>
                      )}
                      <div className={cn('flex', mine ? 'justify-end' : 'justify-start', grouped ? 'mt-0.5' : 'mt-3')}>
                        <div className={cn('max-w-[88%] sm:max-w-[75%] flex flex-col', mine ? 'items-end' : 'items-start')}>
                          <div className={cn(
                            'px-3.5 py-2.5 text-[13px] sm:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm',
                            mine ? 'bg-primary text-white rounded-2xl rounded-br-md' : 'bg-muted/50 border rounded-2xl rounded-bl-md'
                          )}>
                            {formatMessage(msg.text)}
                          </div>
                          {lastOfGroup && (
                            <div className="flex items-center gap-1 px-1 mt-1 text-[10px] font-medium text-muted-foreground">
                              {!mine && <span>{isHumanSupportPresent ? 'Atendente' : 'Assistente'} ·</span>}
                              <span>{timeLabel(msg.createdAt)}</span>
                              {mine && d && <CheckCheck className="w-3 h-3 text-primary/60" />}
                            </div>
                          )}
                          {!mine && msg.offerTicket && idx === localMessages.length - 1 && !activeTicket && !dismissedOffers.includes(String(msg.id || idx)) && (
                            <div className="mt-2 rounded-2xl border bg-background p-3 space-y-2 max-w-full animate-in fade-in duration-300">
                              <p className="text-xs font-bold">Quer abrir um chamado para falar com o suporte humano?</p>
                              <div className="flex flex-wrap gap-2">
                                <Button type="button" size="sm" className="h-8 rounded-full text-xs font-black gap-1.5" disabled={isCreatingTicket}
                                  onClick={() => { setDismissedOffers((o) => [...o, String(msg.id || idx)]); handleCreateSupportTicket(msg.offerReason || undefined); }}>
                                  {isCreatingTicket ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Headphones className="w-3.5 h-3.5" />} Abrir chamado
                                </Button>
                                <Button type="button" size="sm" variant="outline" className="h-8 rounded-full text-xs font-bold"
                                  onClick={() => setDismissedOffers((o) => [...o, String(msg.id || idx)])}>
                                  Agora não
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isAiThinking && (
                  <div className="flex justify-start mt-3 animate-in fade-in duration-300">
                    <div className="bg-muted/50 border rounded-2xl rounded-bl-md px-4 py-3">{dots('bg-primary/60')}</div>
                  </div>
                )}
                {isSupportTyping && (
                  <div className="mt-3 animate-in fade-in duration-300">
                    <div className="inline-flex bg-primary/5 border border-primary/10 rounded-2xl rounded-bl-md px-4 py-3">{dots('bg-primary/60')}</div>
                    <p className="text-[10px] font-medium text-primary mt-1 ml-1">Atendente está digitando...</p>
                  </div>
                )}
              </div>

              {showJump && (
                <button type="button" onClick={() => { scrollToBottom(); setShowJump(false); }}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-primary text-white text-xs font-black px-3.5 py-2 shadow-lg animate-in fade-in zoom-in">
                  <ChevronDown className="w-4 h-4" /> Novas mensagens
                </button>
              )}
            </div>

            {/* Atalhos + campo de envio */}
            <div className="border-t bg-surface shrink-0">
              {!isHumanSupportPresent && (
                <div data-tour="s-chips" className="flex gap-2 overflow-x-auto px-3 sm:px-6 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {quickChips.map((c) => (
                    <button key={c.key} type="button" disabled={isSending || isEndingChat} onClick={() => onTopic(c.key)}
                      className={cn('shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors disabled:opacity-50',
                        c.key === '6' ? 'bg-primary text-white border-primary' : 'bg-muted/30 hover:bg-primary/5 hover:border-primary/30')}>
                      {c.label}
                    </button>
                  ))}
                </div>
              )}
              {activeTicket && !isHumanSupportPresent && (
                <p className="flex items-center gap-1.5 px-3 sm:px-6 pt-2 text-[11px] font-medium text-muted-foreground">
                  <Clock className="w-3 h-3" /> Ticket aberto. Escreva sua dúvida que o atendente responde por aqui.
                </p>
              )}
              {showComposer && (
              <form data-tour="s-compose" onSubmit={handleSendMessage} className="flex items-end gap-2 p-3 sm:px-6 sm:pb-4">
                <Textarea
                  value={message}
                  rows={1}
                  onChange={(e) => { setMessage(e.target.value); handleTyping(); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendText(message, true); }
                  }}
                  maxLength={500}
                  placeholder="Escreva sua dúvida..."
                  className="min-h-[44px] max-h-32 resize-none rounded-2xl bg-muted/30 border-transparent text-base sm:text-sm font-medium py-3"
                  disabled={isEndingChat}
                />
                <Button type="submit" size="icon" className="h-11 w-11 rounded-xl shrink-0 shadow-lg" disabled={!message.trim() || isSending || isEndingChat} aria-label="Enviar">
                  {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                </Button>
              </form>
              )}
              {!showComposer && <div className="h-3" />}
            </div>
          </section>
        </div>
      </main>

      {/* z acima do menu inferior (z-105) e espaço para a barra do sistema, para nada ficar cortado */}
      <Sheet open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <SheetContent side="bottom" className="z-[130] max-h-[88dvh] overflow-y-auto rounded-t-3xl px-4 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6">
          <SheetHeader className="text-left">
            <SheetTitle className="font-black uppercase tracking-tight text-sm">Seu atendimento</SheetTitle>
            <SheetDescription className="sr-only">Ticket, tópicos e encerramento do atendimento</SheetDescription>
          </SheetHeader>
          <div className="mt-3 pb-2">{infoPanel}</div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent className="rounded-[2rem] border-none shadow-2xl p-8">
          <AlertDialogHeader className="text-center space-y-4">
             <div className="mx-auto w-fit p-4 rounded-3xl bg-destructive/10 text-destructive">
                <AlertTriangle className="w-10 h-10" />
             </div>
             <div className="space-y-2">
                <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">Finalizar Atendimento?</AlertDialogTitle>
                <AlertDialogDescription className="text-xs font-medium leading-relaxed">
                  Isso apagará permanentemente o seu histórico de mensagens desta sessão e encerrará qualquer ticket ativo.
                </AlertDialogDescription>
             </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-3 pt-4">
            <AlertDialogCancel className="h-12 rounded-xl font-black uppercase tracking-widest text-[10px] bg-muted border-none hover:bg-muted/80">Manter Chat</AlertDialogCancel>
            <AlertDialogAction 
              onClick={(e) => { e.preventDefault(); handleFinalCleanup(); }}
              disabled={isEndingChat}
              className="h-12 rounded-xl font-black uppercase tracking-widest text-[10px] bg-destructive text-white hover:bg-destructive/90 shadow-lg shadow-destructive/20"
            >
              {isEndingChat ? <Loader2 className="animate-spin w-4 h-4" /> : "Encerrar e Limpar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
