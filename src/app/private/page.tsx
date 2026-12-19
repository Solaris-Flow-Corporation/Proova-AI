'use client';

import { vocabFor, capFirst } from '@/lib/business';
import { categoriesOf, categoryLabel } from '@/lib/critic-categories';
import { markFirstApproved } from '@/lib/activation';
import { AppSideMenu } from '@/components/app-menu';
import { useMemo, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  Loader2,
  RefreshCw,
  Star,
  Clock,
  Shield,
  Inbox,
  Trash2,
  Sparkles,
  CheckCircle2,
  Globe,
  MessageCircle,
  Mail,
  Copy,
  Undo2,
  BellRing,
  XCircle,
  CircleHelp,
  Bot,
  Phone,
  Search,
  Download,
  Users,
  ChevronDown,
  Archive,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUser, useFirestore, useDoc, useAuth, useCollection } from '@/firebase';
import { useActiveBusiness, useBusinessById } from '@/hooks/use-business';
import { doc, collection, query, orderBy, deleteDoc, updateDoc, getDocs, limit, arrayUnion, where, addDoc, serverTimestamp } from 'firebase/firestore';
import Link from 'next/link';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import { InboxSkeleton } from '@/components/inbox-skeleton';
import { signOut } from 'firebase/auth';
import { OnboardingTour, type TourStep } from '@/components/onboarding-tour';
import { usePageTour } from '@/hooks/use-page-tour';
import { registerDevice } from '@/lib/push-devices-client';
import { getPushToken, isPushOff, setPushOff } from '@/lib/push-client';
import { generateInboxReplyAction } from '@/app/actions/ai-reply-actions';

type Filter = 'open' | 'resolved' | 'all';

const isResolved = (f: any) => f?.status === 'resolved';

function timeAgo(d?: Date | null) {
  if (!d) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'agora mesmo';
  if (mins < 60) return `há ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `há ${h} h`;
  const days = Math.floor(h / 24);
  return `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

/** Quebra o contato deixado pelo cliente em WhatsApp (só dígitos) e/ou e-mail. */
function contactOf(f: any): { phone: string | null; email: string | null; raw: string | null } {
  const raw: string | null = f?.contactInfo || null;
  const phone = raw && !raw.includes('@') ? raw.replace(/\D/g, '') || null : null;
  const email = raw && raw.includes('@') ? raw : f?.userEmail || null;
  return { phone, email, raw };
}

/** Responsável e nota interna da crítica (só a equipe vê; o cliente nunca). Salva ao sair do campo. */
function TeamPanel({ f, db, uid, people, locked }: { f: any; db: any; uid: string; people: string[]; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const [assignee, setAssignee] = useState<string>(f.assignee || '');
  const [note, setNote] = useState<string>(f.internalNote || '');
  const save = (data: Record<string, any>) =>
    updateDoc(doc(db, 'businesses', uid, 'private_feedbacks', f.id), data).catch(() => toast({ variant: 'destructive', title: 'Não foi possível salvar' }));
  // Depois de resolvida, a equipe e a nota ficam só para leitura (reabra para editar).
  if (locked) {
    return (
      <div className="rounded-2xl border border-dashed border-muted-foreground/20 bg-muted/30 p-3 space-y-1.5">
        <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground"><Users className="w-3.5 h-3.5" /> Equipe{f.assignee ? ` · ${f.assignee}` : ''}</p>
        {f.internalNote ? <p className="text-xs font-medium whitespace-pre-wrap break-words">{f.internalNote}</p> : <p className="text-[11px] text-muted-foreground">Sem nota interna.</p>}
        <p className="text-[10px] text-muted-foreground">Resolvida: para alterar a equipe ou a nota, reabra o feedback.</p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-dashed border-primary/20 bg-primary/5 p-3 space-y-2">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary">
        <Users className="w-3.5 h-3.5" /> Equipe{assignee ? ` · ${assignee}` : ''}{note && !open ? ' · com nota' : ''}
        <span className="ml-auto text-muted-foreground">{open ? 'fechar' : 'abrir'}</span>
      </button>
      {open && (
        <div className="space-y-2">
          <Input list={`team-${f.id}`} value={assignee} maxLength={40} placeholder="Responsável (ex.: Ana, recepção)"
            onChange={(e) => setAssignee(e.target.value)} onBlur={() => assignee.trim() !== (f.assignee || '') && save({ assignee: assignee.trim() || null })}
            className="h-10 rounded-xl bg-surface text-xs font-bold" />
          <datalist id={`team-${f.id}`}>{people.map((p) => <option key={p} value={p} />)}</datalist>
          <Textarea value={note} maxLength={600} rows={2} placeholder="Nota interna (só a equipe vê)"
            onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== (f.internalNote || '') && save({ internalNote: note.trim() || null, internalNoteAt: serverTimestamp() })}
            className="rounded-xl bg-surface text-xs font-medium" />
        </div>
      )}
    </div>
  );
}

/** Dono: convida pessoas (por e-mail Google) para ajudar a responder o Inbox. Até 5. */
function TeamAccess({ uid, db, user }: { uid: string; db: any; user: any }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const q = useMemo(() => (db ? query(collection(db, 'businesses', uid, 'members')) : null), [db, uid]);
  const { data: members } = useCollection(q);
  const call = async (action: 'invite' | 'remove', mail: string) => {
    setBusy(true);
    try {
      const idToken = await user.getIdToken();
      const r = await fetch('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ businessId: uid, action, email: mail }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error === 'limit' ? 'Limite de 5 pessoas.' : j.error === 'self' ? 'Esse é o seu e-mail.' : j.error === 'bad_request' ? 'E-mail inválido.' : 'Não foi possível salvar.');
      if (action === 'invite') { setEmail(''); toast({ title: 'Convite enviado', description: 'A pessoa entra com o Google usando este e-mail.' }); }
    } catch (e: any) { toast({ variant: 'destructive', title: e.message || 'Erro' }); }
    setBusy(false);
  };
  return (
    <Card data-tour="i-team" className="rounded-2xl border-none shadow-sm p-4 bg-surface space-y-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 text-[10px] font-black uppercase tracking-widest">
        <Users className="w-4 h-4 text-primary" /> Equipe com acesso ao Inbox ({members?.length || 0}/5)
        <span className="ml-auto text-muted-foreground">{open ? 'fechar' : 'gerenciar'}</span>
      </button>
      {open && (
        <div className="space-y-3">
          <p className="text-[11px] text-muted-foreground font-medium leading-snug">Quem você convidar entra com o Google e vê só as críticas: responde e marca como resolvido. Não vê planos, pagamentos nem configurações.</p>
          <div className="flex gap-2">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@gmail.com" className="h-11 rounded-xl text-xs font-bold" />
            <Button onClick={() => call('invite', email)} disabled={busy || !email.includes('@')} className="h-11 rounded-xl text-[10px] font-black uppercase tracking-widest">{busy ? <Loader2 className="animate-spin w-4 h-4" /> : 'Convidar'}</Button>
          </div>
          {(members || []).map((m: any) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-xs font-bold">
              <span className="truncate">{m.email || m.id}</span>
              <button type="button" onClick={() => call('remove', m.email || m.id)} disabled={busy} className="shrink-0 text-destructive text-[10px] font-black uppercase">Remover</button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function PrivateInboxPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const auth = useAuth();
  const router = useRouter();

  const [isProcessing, setIsProcessing] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('open');
  const [tab, setTab] = useState('critics');
  const [openDraft, setOpenDraft] = useState<string | null>(null);
  const [genId, setGenId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [hotId, setHotId] = useState<string | null>(null); // card cujo botão de arquivar está em foco: ganha um tom avermelhado
  const [pushState, setPushState] = useState<'hidden' | 'ask' | 'busy'>('hidden');
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  // Convidado da equipe: abre o Inbox de outra conta com ?business=ID_DA_EMPRESA (só críticas; sem curadoria, publicar ou arquivar).
  // (?business=ID_DA_EMPRESA; sem o parâmetro vale a empresa ativa da própria conta.)
  const [bizParam, setBizParam] = useState<string | null>(null);
  const [paramReady, setParamReady] = useState(false);
  useEffect(() => { setBizParam(new URLSearchParams(window.location.search).get('business')); setParamReady(true); }, []);
  const active = useActiveBusiness();
  const isMember = paramReady && !active.loading && !!bizParam && !!user && !active.businesses.some((b) => b.id === bizParam);
  const memberBiz = useBusinessById(isMember ? bizParam : null);
  const ownBiz = (bizParam && active.businesses.find((b) => b.id === bizParam)) || active.business;
  const business: any = isMember ? memberBiz.business : ownBiz;
  const bizId = (business?.id || null) as string;
  // Dono: perfil (plano) + empresa. Equipe: só a empresa, com o plano do dono espelhado em ownerPlan.
  const userData = useMemo(() => {
    if (!business) return null;
    if (isMember) return { ...business, membershipStatus: business.ownerPlan === 'pro' ? 'enterprise' : business.ownerPlan === 'premium' ? 'starter' : 'base' } as any;
    return { ...(active.userData || {}), ...business } as any;
  }, [business, isMember, active.userData]);
  const userDataLoading = !paramReady || active.loading || (isMember && memberBiz.loading);
  const vocab = vocabFor(userData?.businessType);
  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const bizRef = useMemo(() => (db && bizId ? doc(db, 'businesses', bizId) : null), [db, bizId]);
  useEffect(() => { if (active.hasNoBusiness && !bizParam && paramReady) router.replace('/settings?aba=empresa'); }, [active.hasNoBusiness, bizParam, paramReady, router]);
  const tour = usePageTour(isMember ? null : userDocRef, active.userData, 'inboxTourV2Done');

  useEffect(() => {
    if (!authLoading && !user) { const o = new URLSearchParams(window.location.search).get('business'); router.replace(o ? `/login?convite=${encodeURIComponent(o)}` : '/login'); }
  }, [user, authLoading, router]);

  const membershipLabel = useMemo(() => {
    const status = userData?.membershipStatus;
    if (status === 'enterprise') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'EM TESTE';
    if (status === 'expired') return 'EXPIRADO';
    return 'SEM PLANO';
  }, [userData]);
  const isPaid = ['gold', 'enterprise', 'trial', 'pilot'].includes(userData?.membershipStatus);

  const testimonialsPendingQuery = useMemo(() => {
    if (!db || !user || !bizId) return null;
    return query(collection(db, 'businesses', bizId, 'testimonials'), where('status', '==', 'pending'), orderBy('createdAt', 'desc'));
  }, [db, user, bizId]);

  const privateFeedbacksQuery = useMemo(() => {
    if (!db || !user || !bizId) return null;
    return query(collection(db, 'businesses', bizId, 'private_feedbacks'), orderBy('createdAt', 'desc'), limit(200));
  }, [db, user, bizId]);

  const { data: pendingList, loading: pendingLoading } = useCollection(testimonialsPendingQuery);
  const { data: rawFeedbacks, loading: feedbackLoading } = useCollection(privateFeedbacksQuery);
  // Arquivados somem do Inbox (lista, contadores e filtros), mas continuam no banco e entram na nota média das métricas.
  const feedbackList = useMemo(() => (rawFeedbacks ? rawFeedbacks.filter((f: any) => f.archived !== true) : rawFeedbacks), [rawFeedbacks]);

  // Resultados do Inbox nos últimos 30 dias (calculado no navegador a partir das críticas já carregadas).
  const inboxStats = useMemo(() => {
    const since = Date.now() - 30 * 86400000;
    const list = (feedbackList || []).filter((f: any) => (f.createdAt?.toMillis?.() ?? 0) >= since);
    const resolved = list.filter((f: any) => isResolved(f));
    const times = resolved
      .map((f: any) => (f.resolvedAt?.toMillis?.() ?? 0) - (f.createdAt?.toMillis?.() ?? 0))
      .filter((ms: number) => ms > 0);
    const avgMs = times.length ? times.reduce((a: number, b: number) => a + b, 0) / times.length : null;
    const stale = (feedbackList || []).filter((f: any) => !isResolved(f) && Date.now() - (f.createdAt?.toMillis?.() ?? Date.now()) >= 24 * 3600000).length;
    return { received: list.length, resolved: resolved.length, rate: list.length ? Math.round((resolved.length / list.length) * 100) : null, avgMs, stale };
  }, [feedbackList]);
  const fmtDuration = (ms: number | null) => {
    if (ms == null) return '—';
    const h = ms / 3600000;
    return h < 1 ? `${Math.max(1, Math.round(ms / 60000))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dias`;
  };

  const openCount = useMemo(() => (feedbackList || []).filter((f: any) => !isResolved(f)).length, [feedbackList]);
  const resolvedCount = (feedbackList?.length || 0) - openCount;
  const [sort, setSort] = useState<'urgent' | 'recent'>('urgent');
  const [q, setQ] = useState('');
  const [ratingF, setRatingF] = useState<'all' | '1' | '2' | '3'>('all');
  const [assigneeF, setAssigneeF] = useState('all');
  const people = useMemo(() => Array.from(new Set((feedbackList || []).map((f: any) => String(f.assignee || '').trim()).filter(Boolean))).sort() as string[], [feedbackList]);
  // Urgência: nota baixa, cliente que deixou contato e tempo parado. Em aberto vem antes de resolvido.
  const urgencyOf = (f: any) => {
    const hours = (Date.now() - (f.createdAt?.toMillis?.() ?? Date.now())) / 3600000;
    const c = contactOf(f);
    return (4 - (Number(f.rating) || 3)) * 2 + (c.phone || (c.raw && c.raw.includes('@')) ? 2 : 0) + Math.min(hours / 24, 6);
  };
  const visibleFeedbacks = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (feedbackList || []).filter((f: any) => (filter === 'all' ? true : filter === 'resolved' ? isResolved(f) : !isResolved(f)))
      .filter((f: any) => ratingF === 'all' || String(f.rating) === ratingF)
      .filter((f: any) => assigneeF === 'all' || (assigneeF === '_none' ? !f.assignee : f.assignee === assigneeF))
      .filter((f: any) => !needle || [f.userName, f.text, f.contactInfo, f.userEmail, f.assignee, f.internalNote, ...categoriesOf(f).map(categoryLabel)].some((v) => String(v || '').toLowerCase().includes(needle)));
    if (sort === 'recent') return list;
    return [...list].sort((a: any, b: any) => (Number(isResolved(a)) - Number(isResolved(b))) || (isResolved(a) ? 0 : urgencyOf(b) - urgencyOf(a)));
  }, [feedbackList, filter, sort, q, ratingF, assigneeF]); // eslint-disable-line react-hooks/exhaustive-deps

  // Exporta o que está na tela (já com busca e filtros) em CSV para o Excel (separador ;).
  const exportCsv = () => {
    const esc = (v: any) => { let t = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=+\-@]/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; };
    const fmt = (ts: any) => (ts?.toDate ? ts.toDate().toLocaleString('pt-BR') : '');
    const head = ['Data', 'Nome', 'Nota', 'Motivos', 'Crítica', 'Contato', 'Status', 'Responsável', 'Nota interna', 'Resolvida em'];
    const rows = visibleFeedbacks.map((f: any) => [fmt(f.createdAt), f.userName, f.rating, categoriesOf(f).map(categoryLabel).join(' / '), f.text, contactOf(f).raw || f.userEmail || '', isResolved(f) ? 'Resolvida' : 'Aberta', f.assignee, f.internalNote, fmt(f.resolvedAt)]);
    const csv = '\ufeff' + [head, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `inbox-proova-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Motivos mais citados (30 dias).
  const topReasons = useMemo(() => {
    const since = Date.now() - 30 * 86400000;
    const count: Record<string, number> = {};
    (feedbackList || []).filter((f: any) => (f.createdAt?.toMillis?.() ?? 0) >= since).forEach((f: any) => categoriesOf(f).forEach((c) => { count[c] = (count[c] || 0) + 1; }));
    const rows = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { rows, max: Math.max(1, ...rows.map((r) => r[1])) };
  }, [feedbackList]);

  // O selo do menu lê `inboxNewCount` do perfil (sem leituras extras): aqui ele se corrige sozinho.
  useEffect(() => {
    if (!bizRef || !userData || feedbackLoading || !feedbackList) return;
    if (!isMember && (Number(userData.inboxNewCount) || 0) !== openCount) updateDoc(bizRef, { inboxNewCount: openCount }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCount, feedbackLoading, !!userData]);

  // Avisos push: se já autorizado, só renova o token; se ainda não, oferece ativar (planos pagos).
  const sendTokenToServer = async (token: string) => {
    if (!db || !user) return;
    await registerDevice(db, user.uid, token);
  };
  useEffect(() => {
    if (!user || !isPaid || typeof window === 'undefined' || !('Notification' in window) || !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return;
    if (Notification.permission === 'granted') {
      if (!isPushOff(user.uid)) getPushToken().then(sendTokenToServer).catch(() => {});
    } else if (Notification.permission === 'default') {
      try { if (localStorage.getItem('proova_push_dismissed') === '1') return; } catch {}
      setPushState('ask');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isPaid]);
  const enablePush = async () => {
    setPushState('busy');
    try {
      await sendTokenToServer(await getPushToken());
      setPushOff(user!.uid, false);
      setPushState('hidden');
      toast({ title: 'Avisos ativados', description: 'Você será avisado no celular quando chegar um feedback crítico.' });
    } catch (e: any) {
      setPushState('hidden');
      toast({ variant: 'destructive', title: 'Não foi possível ativar', description: e?.message || 'Tente novamente.' });
    }
  };
  const dismissPush = () => {
    try { localStorage.setItem('proova_push_dismissed', '1'); } catch {}
    setPushState('hidden');
  };

  const firstWidgetInject = async (id: string) => {
    if (!db || !user) return;
    const widgetsSnap = await getDocs(query(collection(db, 'businesses', bizId, 'widgets'), limit(1)));
    if (!widgetsSnap.empty) await updateDoc(widgetsSnap.docs[0].ref, { selectedTestimonialIds: arrayUnion(id) });
  };

  const handleApproveTestimonial = async (id: string) => {
    if (!db || !user || isProcessing) return;
    setIsProcessing(id);
    try {
      await updateDoc(doc(db, 'businesses', bizId, 'testimonials', id), { status: 'approved' });
      await firstWidgetInject(id);
      markFirstApproved(bizRef, userData);
      toast({ title: 'Publicado!', description: 'Avaliação aprovada e adicionada ao seu mural.' });
    } catch {
      toast({ variant: 'destructive', title: 'Erro na aprovação' });
    } finally {
      setIsProcessing(null);
    }
  };

  const handleArchiveTestimonial = async (id: string) => {
    if (!db || !user || isProcessing) return;
    setIsProcessing(id);
    try {
      await updateDoc(doc(db, 'businesses', bizId, 'testimonials', id), { status: 'archived' });
      toast({ title: 'Arquivado', description: 'A avaliação saiu da fila.' });
    } catch {
      toast({ variant: 'destructive', title: 'Erro ao arquivar' });
    } finally {
      setIsProcessing(null);
    }
  };

  const handleToggleResolved = async (f: any) => {
    if (!db || !user || isProcessing) return;
    setIsProcessing(f.id);
    try {
      const nowResolved = !isResolved(f);
      await updateDoc(doc(db, 'businesses', bizId, 'private_feedbacks', f.id), nowResolved ? { status: 'resolved', resolvedAt: serverTimestamp(), resolvedBy: String(f.assignee || user.displayName || user.email?.split('@')[0] || '').slice(0, 60) || null } : { status: 'new', resolvedAt: null, resolvedBy: null });
      toast({ title: nowResolved ? 'Marcado como resolvido' : 'Reaberto', description: nowResolved ? `Boa! Esse ${vocab.cliente} foi atendido.` : 'O feedback voltou para as novas.' });
    } catch {
      toast({ variant: 'destructive', title: 'Erro ao atualizar' });
    } finally {
      setIsProcessing(null);
    }
  };

  const handlePromoteToPublic = async (feedback: any) => {
    if (!db || !user || isProcessing) return;
    const warn = feedback.consent?.publish ? '' : feedback.consent?.improvement ? `\n\nAtenção: o ${vocab.cliente} autorizou apenas o uso interno do feedback (estudo e melhoria), não a publicação. Publicar sem a autorização dele não é recomendado.` : `\n\nAtenção: este feedback é antigo e não tem registro de autorização de publicação do ${vocab.cliente}.`;
    if (!window.confirm(`Publicar este feedback de ${feedback.rating} estrela(s) na sua página pública? Ele ficará visível para qualquer pessoa.${warn}`)) return;
    setIsProcessing(feedback.id);
    try {
      const newDocRef = await addDoc(collection(db, 'businesses', bizId, 'testimonials'), {
        userName: feedback.userName,
        userEmail: feedback.userEmail || '',
        rating: feedback.rating,
        text: feedback.text,
        videoUrl: feedback.videoUrl || null,
        photoUrl: feedback.photoUrl || null,
        consent: feedback.consent || null,
        status: 'approved',
        createdAt: serverTimestamp(),
        source: 'cloned_from_private',
      });
      await firstWidgetInject(newDocRef.id);
      markFirstApproved(bizRef, userData);
      await deleteDoc(doc(db, 'businesses', bizId, 'private_feedbacks', feedback.id));
      toast({ title: 'Feedback publicado', description: 'O item foi movido para os depoimentos públicos.' });
    } catch (err) {
      console.error(err);
      toast({ variant: 'destructive', title: 'Erro ao publicar' });
    } finally {
      setIsProcessing(null);
    }
  };

  // Arquivar (no lugar de excluir): o feedback sai do Inbox, mas continua guardado e contando na nota média das métricas.
  const handleDeleteFeedback = async (id: string) => {
    if (!db || !user) return;
    if (!window.confirm('Arquivar este feedback? Ele some do Inbox, mas continua contando na nota média.')) return;
    // O card dobra para trás enquanto a altura vai a zero: a lista fecha o buraco junto. Sem animação, apaga direto.
    const el = document.querySelector<HTMLElement>(`[data-fb-id="${CSS.escape(id)}"]`);
    let anim: Animation | null = null;
    if (el && typeof el.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setHotId(null);
      const h = el.offsetHeight;
      el.style.overflow = 'hidden';
      anim = el.animate([
        { height: `${h}px`, opacity: 1, transform: 'perspective(500px) rotateX(0deg)', filter: 'blur(0px)' },
        { opacity: 0.9, transform: 'perspective(500px) rotateX(-55deg)', filter: 'blur(0.5px)', offset: 0.45 },
        { height: '0px', marginTop: '0px', marginBottom: '0px', opacity: 0, transform: 'perspective(500px) rotateX(-90deg)', filter: 'blur(1.5px)' },
      ], { duration: 520, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    }
    try {
      await Promise.all([updateDoc(doc(db, 'businesses', bizId, 'private_feedbacks', id), { archived: true, archivedAt: serverTimestamp() }), anim ? anim.finished.catch(() => {}) : Promise.resolve()]);
      setExpandedId((cur) => (cur === id ? null : cur));
      toast({ title: 'Arquivado', description: 'O feedback saiu do Inbox e continua contando na nota média.' });
    } catch {
      anim?.cancel();
      toast({ variant: 'destructive', title: 'Erro ao arquivar' });
    }
  };

  // Resposta por IA sob demanda: só quando o dono clica (consome 1 resposta da cota mensal).
  const handleGenerateReply = async (f: any) => {
    if (!user || genId) return;
    setGenId(f.id);
    try {
      const idToken = await user.getIdToken();
      const r = await generateInboxReplyAction(idToken, f.id, bizId);
      if (!r.ok) { toast({ variant: 'destructive', title: 'Não foi possível gerar a mensagem', description: r.error }); return; }
      setOpenDraft(f.id);
      toast({ title: 'Mensagem gerada', description: `${r.remaining} resposta${r.remaining === 1 ? '' : 's'} de IA restante${r.remaining === 1 ? '' : 's'} neste mês.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Não foi possível gerar a mensagem', description: e?.message || 'Tente novamente.' });
    } finally {
      setGenId(null);
    }
  };

  const copyText = async (text: string, msg = 'Copiado!') => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: msg });
    } catch {
      toast({ variant: 'destructive', title: 'Não foi possível copiar' });
    }
  };

  const company = userData?.companyName || `${vocab.nossaEmpresa}`;
  const defaultMessage = (name: string) =>
    `Olá, ${String(name || '').split(' ')[0] || 'tudo bem'}! Aqui é da ${company}. Vimos o seu feedback e queremos entender melhor o que aconteceu para resolver. Pode nos contar mais?`;

  // Passos cujo alvo não existe na tela (ex.: motivos sem críticas, equipe para convidado) são pulados pelo tour.
  const tourSteps: TourStep[] = useMemo(
    () => [
      { title: 'Seu Inbox 🛡️', text: 'Aqui chegam os feedbacks de 1 a 3 estrelas. Eles ficam só com você, não aparecem na sua página pública, e você é avisado na hora (e lembrado se algum ficar parado).' },
      { target: 'i-info', title: 'O que chega aqui', text: 'Críticas vão para a aba "Críticas". Avaliações de 4 e 5 estrelas só com nota (sem comentário) esperam sua aprovação na "Curadoria".' },
      { target: 'i-stats', title: 'Seus números', text: 'Críticas dos últimos 30 dias, quantas foram resolvidas, o tempo médio para resolver e quantas estão abertas há mais de 24 horas.' },
      { target: 'i-reasons', title: 'Motivos mais citados', text: `A IA identifica o motivo de cada crítica (espera, atendimento, preço…) e mostra o que mais incomoda seus ${vocab.clientes}.` },
      { target: 'i-team', title: 'Equipe', text: 'Convide até 5 pessoas pelo e-mail Google para ajudar a responder. Elas veem só o Inbox, nada de planos ou configurações.' },
      { target: 'i-tabs', title: 'Duas filas', text: `Críticas: ${vocab.clientes} que precisam de atenção. Curadoria: avaliações aguardando você aprovar antes de aparecerem no mural.`, onEnter: () => setTab('critics') },
      { target: 'i-curation', title: 'Curadoria', text: 'Avaliações de 4 e 5 estrelas que vieram só com a nota ficam aqui. Você aprova antes de elas aparecerem no mural público.' },
      { target: 'i-filters', title: 'Novas, resolvidas e urgentes', text: `Veja o que ainda precisa de resposta. "Mais urgentes" coloca no topo notas baixas, ${vocab.clientes} com contato e críticas paradas há mais tempo.` },
      { target: 'i-search', title: 'Busque, filtre e exporte', text: 'Procure por nome, texto ou motivo, filtre por nota ou responsável e baixe tudo em CSV para o Excel.' },
      { target: 'i-card', title: 'Cada crítica', text: 'Cada crítica é um card compacto: nome, estrelas e se já foi resolvida (e por quem). Toque no card para abrir o texto, os motivos, o contato, a mensagem com IA e os botões de resolver, reabrir e publicar. Depois de resolvida, a equipe fica travada.' },
      { target: 'i-help', title: 'Pronto! 🎉', text: 'Para rever este tour quando quiser, toque no ? ao lado do título do Inbox.' },
    ],
    [vocab],
  );

  if (authLoading || !paramReady || userDataLoading || (user && !userData)) return <InboxSkeleton />;

  return (
    <div className="min-h-screen bg-muted/20 flex flex-col font-body text-foreground overflow-x-hidden">
      {tour.open && <OnboardingTour steps={tourSteps} onFinish={tour.finish} />}
      <header className="bg-surface border-b h-16 md:h-20 flex items-center px-2 md:px-4 fixed top-0 w-full z-[120] shadow-sm backdrop-blur-md bg-surface/95">
        <div className="flex items-center gap-2 flex-1">
          {!isMember && (
          <button
            ref={toggleButtonRef}
            type="button"
            onClick={() => setIsMenuOpen((o) => !o)}
            className="h-10 w-10 rounded-xl hover:bg-primary/5 text-primary border border-primary/10 transition-all flex items-center justify-center focus:outline-none z-[150] relative"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5">
              <line x1="4" y1="7" x2="20" y2="7" className={cn('origin-center transition-all', isMenuOpen ? 'translate-y-[5px] rotate-45' : '')} />
              <line x1="4" y1="12" x2="20" y2="12" className={cn('origin-center transition-all', isMenuOpen ? 'opacity-0' : '')} />
              <line x1="4" y1="17" x2="20" y2="17" className={cn('origin-center transition-all', isMenuOpen ? '-translate-y-[5px] -rotate-45' : '')} />
            </svg>
          </button>
          )}
          <Link href={isMember ? '#' : '/dash'} className={cn('flex items-center group', !isMember && '-ml-2')}>
            <div className="relative w-[140px] h-[46px] md:w-[280px] md:h-[93px]">
              <Image src="/logo-proovaai-whitemode.png" alt="Logo" fill className="object-contain object-left dark:hidden" priority />
              <Image src="/logo-proovaai-darkmode.png" alt="Logo" fill className="object-contain object-left hidden dark:block" priority />
            </div>
          </Link>
        </div>

        <div className="ml-auto flex items-center gap-2 md:gap-4">
          <ThemeToggle className="flex border-none bg-transparent shadow-none hover:bg-transparent" />
          {isMember && <Button variant="ghost" onClick={() => auth && signOut(auth).then(() => router.replace('/login'))} className="h-9 rounded-xl text-[10px] font-black uppercase tracking-widest">Sair</Button>}
        </div>
      </header>

      {!isMember && <AppSideMenu companySlug={userData?.companySlug} open={isMenuOpen} onOpenChange={setIsMenuOpen} toggleRef={toggleButtonRef} companyName={userData?.companyName} membershipLabel={membershipLabel} isAdmin={userData?.isAdmin === true} pendingCount={pendingList?.length || 0} />}

      <main className="flex-1 p-4 md:p-8 space-y-6 max-w-3xl mx-auto w-full pt-24 md:pt-32 pb-16">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold font-headline tracking-tight flex items-center gap-3">
              <Inbox className="w-7 h-7 md:w-8 md:h-8 text-primary shrink-0" /> Inbox
            </h1>
            <p className="text-sm text-muted-foreground font-medium">Feedbacks críticos e avaliações para aprovar.</p>
          </div>
          <Button data-tour="i-help" type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-xl shrink-0 text-muted-foreground" onClick={tour.start} aria-label="Como funciona">
            <CircleHelp className="w-4 h-4" />
          </Button>
        </div>

        <Card data-tour="i-info" className="rounded-3xl border-none shadow-sm p-5 md:p-6 space-y-3 bg-surface">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><Shield className="w-5 h-5" /></div>
            <p className="text-sm font-black uppercase tracking-tight">Como funciona o Inbox</p>
          </div>
          <ul className="text-xs md:text-sm text-muted-foreground font-medium space-y-1.5 leading-snug">
            <li>• Notas de <b className="text-foreground">1 a 3 estrelas</b> ficam só aqui, não aparecem na sua página pública.</li>
            <li>• Se o {vocab.cliente} deixou contato, responda em 1 toque pelo WhatsApp ou e-mail.</li>
            <li>• Avaliações só com nota (sem comentário) esperam sua aprovação na <b className="text-foreground">Curadoria</b>.</li>
          </ul>
          {!isPaid && <p className="text-[11px] text-muted-foreground">Alertas no e-mail e no celular quando chega um feedback crítico estão nos planos <Link href="/pricing" className="underline text-primary font-bold">Proova AI mensal e anual</Link>.</p>}
        </Card>

        {isMember && (
          <div className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs font-bold">Você está no Inbox de <b>{userData?.companyName || 'outra conta'}</b> como equipe: pode responder e marcar como resolvido.</div>
        )}
        {!isMember && user && <TeamAccess uid={bizId} db={db} user={user} />}

        <div data-tour="i-stats" className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Críticas (30 dias)', value: String(inboxStats.received) },
            { label: 'Resolvidas', value: inboxStats.rate == null ? '—' : `${inboxStats.resolved} · ${inboxStats.rate}%` },
            { label: 'Tempo médio p/ resolver', value: fmtDuration(inboxStats.avgMs) },
            { label: 'Abertas há +24 h', value: String(inboxStats.stale), warn: inboxStats.stale > 0 },
          ].map((s) => (
            <Card key={s.label} className="rounded-2xl border-none shadow-sm p-4 bg-surface">
              <p className={cn('text-xl md:text-2xl font-black tabular-nums', (s as any).warn && 'text-amber-600')}>{s.value}</p>
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-1">{s.label}</p>
            </Card>
          ))}
        </div>

        {topReasons.rows.length > 0 && (
          <Card data-tour="i-reasons" className="rounded-2xl border-none shadow-sm p-4 md:p-5 bg-surface space-y-3">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Motivos mais citados · 30 dias</p>
            {topReasons.rows.map(([id, n]) => (
              <div key={id} className="space-y-1">
                <div className="flex justify-between text-xs font-bold"><span>{categoryLabel(id)}</span><span className="tabular-nums text-muted-foreground">{n}</span></div>
                <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-primary" style={{ width: `${(n / topReasons.max) * 100}%` }} /></div>
              </div>
            ))}
          </Card>
        )}

        {pushState !== 'hidden' && (
          <div className="flex items-center gap-2 px-4 py-3 bg-primary/5 border border-primary/10 rounded-2xl text-xs font-medium">
            <BellRing className="w-4 h-4 text-primary shrink-0" />
            <span className="flex-1 min-w-0">Quer ser avisado no celular quando chegar um feedback crítico?</span>
            <Button type="button" size="sm" className="h-8 rounded-lg text-[11px] font-black" onClick={enablePush} disabled={pushState === 'busy'}>
              {pushState === 'busy' ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Ativar'}
            </Button>
            <button type="button" onClick={dismissPush} className="text-muted-foreground hover:text-foreground p-1" aria-label="Agora não"><XCircle className="w-4 h-4" /></button>
          </div>
        )}

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList data-tour="i-tabs" className="bg-surface border rounded-2xl h-14 p-1 gap-2 w-full">
            <TabsTrigger value="critics" className="flex-1 rounded-xl text-[10px] font-black uppercase tracking-widest gap-2">
              <Shield className="w-4 h-4" /> Críticas
              {openCount > 0 && <Badge className="bg-destructive text-white border-none text-[9px] h-4 min-w-4 justify-center px-1">{openCount}</Badge>}
            </TabsTrigger>
{!isMember && (            <TabsTrigger data-tour="i-curation" value="curatorship" className="flex-1 rounded-xl text-[10px] font-black uppercase tracking-widest gap-2">
              <Sparkles className="w-4 h-4" /> Curadoria
              {pendingList && pendingList.length > 0 && <Badge className="bg-primary text-white border-none text-[9px] h-4 min-w-4 justify-center px-1">{pendingList.length}</Badge>}
            </TabsTrigger>)}
          </TabsList>

          {/* ---------------- Críticas (Inbox privado) ---------------- */}
          <TabsContent value="critics" className="pt-5 space-y-4">
            <div data-tour="i-filters" className="sticky top-[4.25rem] md:top-24 z-30 -mx-4 px-4 py-2 bg-background/95 backdrop-blur flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {([['open', `Novas${openCount ? ` (${openCount})` : ''}`], ['resolved', `Resolvidas${resolvedCount ? ` (${resolvedCount})` : ''}`], ['all', 'Todas']] as const).map(([k, label]) => (
                <button key={k} type="button" onClick={() => setFilter(k)}
                  className={cn('shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-wide transition-all', filter === k ? 'bg-primary text-white border-primary shadow-md' : 'bg-surface hover:border-primary/30')}>
                  {label}
                </button>
              ))}
              <button type="button" onClick={() => setSort((s) => (s === 'urgent' ? 'recent' : 'urgent'))} className="ml-auto shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-wide bg-surface text-muted-foreground hover:text-foreground">
                {sort === 'urgent' ? 'Mais urgentes' : 'Mais recentes'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <div data-tour="i-search" className="relative basis-full sm:basis-auto sm:flex-1 sm:min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, texto, contato…" className="h-11 rounded-xl pl-9 bg-surface text-xs font-bold" />
              </div>
              <select value={ratingF} onChange={(e) => setRatingF(e.target.value as any)} className="h-11 flex-1 min-w-[8.5rem] rounded-xl border bg-surface px-3 text-xs font-bold" aria-label="Filtrar por nota">
                <option value="all">Todas as notas</option><option value="1">1 estrela</option><option value="2">2 estrelas</option><option value="3">3 estrelas</option>
              </select>
              {people.length > 0 && (
                <select value={assigneeF} onChange={(e) => setAssigneeF(e.target.value)} className="h-11 flex-1 min-w-[8.5rem] rounded-xl border bg-surface px-3 text-xs font-bold" aria-label="Filtrar por responsável">
                  <option value="all">Todos os responsáveis</option><option value="_none">Sem responsável</option>
                  {people.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              )}
              <Button type="button" variant="outline" onClick={exportCsv} disabled={visibleFeedbacks.length === 0} className="h-11 rounded-xl gap-2 text-[10px] font-black uppercase tracking-widest" aria-label="Exportar CSV"><Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">CSV</span></Button>
            </div>

            {feedbackLoading ? (
              <div className="flex justify-center py-16"><Loader2 className="animate-spin h-9 w-9 text-primary/30" /></div>
            ) : visibleFeedbacks.length === 0 ? (
              <Card className="p-10 md:p-14 text-center border-2 border-dashed rounded-[2rem] bg-muted/20 shadow-none">
                <CheckCircle2 className="w-11 h-11 mx-auto mb-3 text-green-500" />
                <p className="text-sm font-black uppercase tracking-widest">{filter === 'resolved' ? 'Nenhum resolvido ainda' : 'Tudo em dia!'}</p>
                <p className="text-xs text-muted-foreground mt-2 max-w-xs mx-auto leading-relaxed">
                  {filter === 'resolved' ? 'Os feedbacks que você marcar como resolvidos aparecem aqui.' : 'Quando alguém deixar de 1 a 3 estrelas pelo seu link de coleta, o feedback chega aqui e só você vê.'}
                </p>
              </Card>
            ) : (
              visibleFeedbacks.map((f: any, idx: number) => {
                const c = contactOf(f);
                const date: Date | null = f.createdAt?.toDate?.() || null;
                const resolved = isResolved(f);
                const first = String(f.userName || '').split(' ')[0] || 'Cliente';
                const msg = f.aiReplyDraft || defaultMessage(f.userName);
                const open = expandedId === f.id;
                const resolver = String(f.resolvedBy || f.assignee || '').trim();
                const hoursOpen = date ? (Date.now() - date.getTime()) / 3600000 : 0;
                const hot = !resolved && (f.rating <= 1 || hoursOpen >= 72);
                return (
                  <Card key={f.id} data-fb-id={f.id} data-tour={idx === 0 ? 'i-card' : undefined} className={cn('rounded-2xl border-none shadow-sm overflow-hidden break-words transition-[opacity,background-color] origin-top', hotId === f.id ? 'bg-red-50 dark:bg-red-950/30' : 'bg-surface', resolved && !open && 'opacity-75')}>
                    {/* Cabeçalho compacto: toque para abrir */}
                    <div className="flex items-center gap-2 p-3 sm:p-4">
                      <button type="button" onClick={() => setExpandedId(open ? null : f.id)} aria-expanded={open} className="flex flex-1 min-w-0 items-center gap-3 text-left">
                        <div className={cn('h-10 w-10 rounded-full flex items-center justify-center font-black text-sm uppercase shrink-0', f.rating <= 2 ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10 text-amber-600')}>{String(f.userName || 'C').trim().charAt(0) || 'C'}</div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-bold text-[13px] sm:text-sm truncate">{f.userName || 'Cliente'}</p>
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="flex gap-0.5 shrink-0">{[1, 2, 3, 4, 5].map((st) => <Star key={st} className={cn('w-3 h-3', st <= f.rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/20')} />)}</div>
                            {resolved ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-green-600 min-w-0"><CheckCircle2 className="w-3 h-3 shrink-0" /><span className="truncate">Resolvido{resolver ? ` por ${resolver}` : ''}</span></span>
                            ) : (
                              <span className={cn('text-[10px] font-black uppercase tracking-wide truncate', hot ? 'text-destructive' : 'text-muted-foreground')}>{hot ? 'Urgente · ' : ''}Não resolvido</span>
                            )}
                          </div>
                        </div>
                        <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', open && 'rotate-180')} />
                      </button>
                      {!isMember && (
                        <Button type="button" variant="ghost" onClick={() => handleDeleteFeedback(f.id)} onPointerEnter={() => setHotId(f.id)} onPointerLeave={() => setHotId(null)} onFocus={() => setHotId(f.id)} onBlur={() => setHotId(null)} className="h-9 w-9 p-0 rounded-xl text-destructive hover:bg-destructive/10 shrink-0" aria-label="Arquivar" title="Arquivar"><Archive className="w-4 h-4" /></Button>
                      )}
                    </div>

                    {open && (
                      <div className="px-3 sm:px-4 pb-4 space-y-4 border-t pt-4 animate-in fade-in duration-200">
                        <p className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="w-2.5 h-2.5 shrink-0" />{timeAgo(date)}{date ? ` · ${date.toLocaleDateString('pt-BR')}` : ''}</p>

                        {f.text?.trim() ? (
                          <div className="p-4 rounded-2xl bg-muted/30 border border-muted"><p className="text-sm leading-relaxed font-medium italic break-words">"{f.text}"</p></div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">O {vocab.cliente} deu a nota, mas não escreveu comentário.</p>
                        )}

                        {categoriesOf(f).length > 0 && (
                          <div className="flex flex-wrap gap-1.5">{categoriesOf(f).map((c2) => <span key={c2} className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-muted-foreground">{categoryLabel(c2)}</span>)}</div>
                        )}

                        {(f.videoUrl || f.photoUrl) && (
                          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                            {f.videoUrl && <a href={f.videoUrl} target="_blank" rel="noopener noreferrer" className="underline text-primary">Ver vídeo enviado</a>}
                            {f.photoUrl && <a href={f.photoUrl} target="_blank" rel="noopener noreferrer" className="underline text-primary">Ver foto enviada</a>}
                          </div>
                        )}

                        {/* Contato do cliente */}
                        {c.raw || c.email ? (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                            {c.phone && <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 text-green-700 dark:text-green-400 px-3 py-1.5"><Phone className="w-3.5 h-3.5" />+{c.phone}</span>}
                            {c.email && <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1.5 min-w-0"><Mail className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{c.email}</span></span>}
                            <button type="button" onClick={() => copyText(c.phone ? `+${c.phone}` : c.email || '', 'Contato copiado!')} className="text-muted-foreground hover:text-foreground p-1.5" aria-label="Copiar contato"><Copy className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">O {vocab.cliente} não deixou contato. Se ele pedir retorno depois do envio, você será avisado.</p>
                        )}

                        {user && <TeamPanel f={f} db={db} uid={bizId} people={people} locked={resolved} />}

                        {/* Sugestão da IA (sob demanda) */}
                        {f.aiReplyDraft ? (
                          <div className="rounded-2xl border border-primary/15 bg-primary/5">
                            <button type="button" onClick={() => setOpenDraft(openDraft === f.id ? null : f.id)} className="w-full flex items-center gap-2 px-4 py-3 text-[11px] font-black uppercase tracking-wide text-primary">
                              <Bot className="w-4 h-4" /> Mensagem sugerida para o WhatsApp <span className="ml-auto text-muted-foreground">{openDraft === f.id ? 'Ocultar' : 'Ver'}</span>
                            </button>
                            {openDraft === f.id && (
                              <div className="px-4 pb-4 space-y-3">
                                <p className="text-sm leading-relaxed whitespace-pre-wrap">{f.aiReplyDraft}</p>
                                <div className="flex flex-wrap gap-2">
                                  <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg text-[11px] font-black gap-1.5" onClick={() => copyText(f.aiReplyDraft, 'Mensagem copiada!')}><Copy className="w-3 h-3" /> Copiar</Button>
                                  {!isMember && (
                                    <Button type="button" size="sm" variant="outline" disabled={!!genId} className="h-8 rounded-lg text-[11px] font-black gap-1.5" onClick={() => handleGenerateReply(f)}>
                                      {genId === f.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Gerar outra
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : !isMember && isPaid ? (
                          <Button type="button" variant="outline" disabled={!!genId} onClick={() => handleGenerateReply(f)} className="w-full h-11 rounded-2xl border-primary/25 text-primary font-black uppercase tracking-wide text-[11px] gap-2">
                            {genId === f.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {genId === f.id ? 'Gerando mensagem…' : 'Gerar mensagem com IA'}
                          </Button>
                        ) : null}

                        {/* Ações */}
                        <div className="grid grid-cols-2 gap-2">
                          {c.phone ? (
                            <a href={`https://wa.me/${c.phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
                              className="col-span-2 h-12 rounded-xl bg-green-600 hover:bg-green-700 text-white font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 transition-all active:scale-[0.98]">
                              <MessageCircle className="w-4 h-4" /> Responder no WhatsApp
                            </a>
                          ) : c.email ? (
                            <a href={`mailto:${c.email}?subject=${encodeURIComponent(`Sobre o seu feedback — ${company}`)}&body=${encodeURIComponent(msg)}`}
                              className="col-span-2 h-12 rounded-xl bg-primary hover:bg-primary/90 text-white font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 transition-all active:scale-[0.98]">
                              <Mail className="w-4 h-4" /> Responder por e-mail
                            </a>
                          ) : null}
                          <Button variant={resolved ? 'outline' : 'default'} onClick={() => handleToggleResolved(f)} disabled={!!isProcessing}
                            className={cn('h-10 sm:h-11 rounded-xl font-black uppercase tracking-wide text-[9px] sm:text-[10px] gap-2', isMember && 'col-span-2')}>
                            {isProcessing === f.id ? <Loader2 className="animate-spin w-4 h-4" /> : resolved ? <Undo2 className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            {resolved ? 'Reabrir' : 'Marcar resolvido'}
                          </Button>
                          {!isMember && (
                            <Button variant="outline" onClick={() => handlePromoteToPublic(f)} disabled={!!isProcessing} className="h-10 sm:h-11 rounded-xl font-black uppercase tracking-wide text-[9px] sm:text-[10px] gap-1.5"><Globe className="w-3.5 h-3.5" /> Publicar</Button>
                          )}
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* ---------------- Curadoria ---------------- */}
          <TabsContent value="curatorship" className="pt-5 space-y-4">
            <p className="text-xs text-muted-foreground font-medium">Avaliações que chegaram só com nota (sem comentário) esperam sua aprovação antes de aparecer no mural.</p>
            {pendingLoading ? (
              <div className="flex justify-center py-16"><Loader2 className="animate-spin h-9 w-9 text-primary/30" /></div>
            ) : (pendingList || []).length === 0 ? (
              <Card className="p-10 md:p-14 text-center border-2 border-dashed rounded-[2rem] bg-muted/20 shadow-none">
                <CheckCircle2 className="w-11 h-11 mx-auto mb-3 text-green-500" />
                <p className="text-sm font-black uppercase tracking-widest">Tudo em dia!</p>
                <p className="text-xs text-muted-foreground mt-2">Sem avaliações aguardando aprovação.</p>
              </Card>
            ) : (
              pendingList?.map((t: any) => (
                <Card key={t.id} className="rounded-[2rem] border-none shadow-sm overflow-hidden p-5 md:p-7 space-y-4 bg-surface">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-black text-xs uppercase shrink-0">{String(t.userName || 'C').substring(0, 2)}</div>
                      <div className="min-w-0"><p className="font-bold text-sm truncate">{t.userName}</p><p className="text-[10px] text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{t.createdAt?.toDate?.().toLocaleDateString('pt-BR')}</p></div>
                    </div>
                    <div className="flex gap-0.5 shrink-0">{[1, 2, 3, 4, 5].map((s) => <Star key={s} className={cn('w-3.5 h-3.5', s <= t.rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/20')} />)}</div>
                  </div>
                  {t.text?.trim() ? <p className="text-sm italic leading-relaxed text-foreground/80">"{t.text}"</p> : <p className="text-xs text-muted-foreground italic">Só a nota, sem comentário.</p>}
                  <div className="flex gap-3 pt-1">
                    <Button onClick={() => handleApproveTestimonial(t.id)} disabled={!!isProcessing} className="flex-1 h-12 rounded-xl font-black uppercase tracking-widest text-[10px] bg-primary hover:bg-primary/90">{isProcessing === t.id ? <Loader2 className="animate-spin" /> : 'Aprovar e publicar'}</Button>
                    <Button variant="ghost" onClick={() => handleArchiveTestimonial(t.id)} disabled={!!isProcessing} className="h-12 w-12 rounded-xl text-destructive hover:bg-destructive/10" aria-label="Arquivar"><Trash2 className="w-5 h-5" /></Button>
                  </div>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}