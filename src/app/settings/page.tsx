'use client';

import { daysUntilRenewal, renewalDate } from '@/lib/billing/renewal';
import { vocabFor } from '@/lib/business';
import { AppSideMenu } from '@/components/app-menu';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { 
  ArrowLeft, 
  Save, 
  Loader2, 
  User, 
  Building2, 
  MapPin, 
  Globe, 
  Lock, 
  Shield, 
  Mail,
  Fingerprint,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  LogOut,
  TrendingUp,
  Layout,
  Inbox,
  Gem,
  Headphones,
  Moon,
  Sun,
  Settings,
  Briefcase,
  MapPinned,
  Sparkles,
  Zap,
  Link2,
  Info,
  AlertCircle,
  Search,
  Navigation,
  ShieldCheck,
  LayoutGrid as LayoutGridIcon,
  BarChart3,
  ImageIcon,
  X,
  Menu,
  BadgeCheck,
  RefreshCw,
  Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAiUsageAction } from '@/app/actions/ai-reply-actions';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription,
  SheetTrigger
} from '@/components/ui/sheet';
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Alert, 
  AlertDescription, 
  AlertTitle 
} from "@/components/ui/alert";
import { useUser, useFirestore, useDoc, useAuth } from '@/firebase';
import { normalizeSlugInput, slugifyCompany, validateSlug, SLUG_MIN } from '@/lib/slug';
import { changeCompanySlug } from '@/lib/slug-client';
import { useActiveBusiness } from '@/hooks/use-business';
import { createBusiness, maxBusinessesFor, BUSINESS_TYPES } from '@/lib/business';
import { ppCaps, ppPlanOf } from '@/lib/pp-plans';
import { doc, updateDoc, serverTimestamp, getDoc, writeBatch, collection, query, where, limit, getDocs } from 'firebase/firestore';
import { signOut, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { toast } from '@/hooks/use-toast';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import { SettingsSkeleton } from '@/components/page-skeleton';
import { OnboardingTour, type TourStep } from '@/components/onboarding-tour';
import { dashboardEntry, paymentReturn } from '@/lib/dashboard-entry';
import { usePageTour } from '@/hooks/use-page-tour';
import { saveGooglePlace } from '@/lib/google-place-client';
import { normalizeBrWhatsapp, formatBrWhatsapp, WHATSAPP_EXAMPLE } from '@/lib/whatsapp';
import { WhatsappInput } from '@/components/whatsapp-input';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { searchGooglePlaces } from '@/app/actions/maps-actions';
import { listGoogleBusinessAccounts, listGoogleBusinessLocations } from '@/app/actions/google-business-actions';
import { Badge } from '@/components/ui/badge';
import { useSetupDraft } from '@/hooks/use-setup-draft';
import { FirstBusinessSetup } from '@/components/first-business-setup';

export default function SettingsPage() {
  const { user, loading: authLoading } = useUser();
  const [aiUsage, setAiUsage] = useState<{ used: number; limit: number; remaining: number; resetAt: number; plan: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    user.getIdToken().then((t) => getAiUsageAction(t)).then((u) => { if (!cancelled) setAiUsage(u); }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);
  const db = useFirestore();
  const auth = useAuth();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data: userData, loading: userDataLoading } = useDoc(userDocRef);
  const { business, businessId, businesses, needsSetup, switchBusiness, loading: bizLoading } = useActiveBusiness();
  // Dados da empresa ativa (nome, link, Google, contadores). O perfil/plano continuam em userData.
  const biz: any = business || {};
  const vocab = vocabFor(biz.businessType);
  const [settingsTab, setSettingsTab] = useState('perfil');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const aba = new URLSearchParams(window.location.search).get('aba');
    if (aba === 'empresa' || aba === 'negocio') setSettingsTab('negocio');
    else if (aba === 'google' || aba === 'perfil') setSettingsTab(aba);
  }, []);
  const maxBiz = maxBusinessesFor(userData?.membershipStatus);
  const [newBizOpen, setNewBizOpen] = useState(false);
  const [extraBizName, setNewBizName] = useState('');
  const [createBizError, setCreateBizError] = useState('');
  const [extraBizType, setNewBizType] = useState('clinica');
  const [isCreatingBiz, setIsCreatingBiz] = useState(false);
  const [setupId, setSetupId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const configuring = needsSetup || (!!businessId && setupId === businessId);
  useEffect(() => {
    if (needsSetup && businessId) setSetupId(businessId);
  }, [needsSetup, businessId]);
  const afterPayment = typeof window !== 'undefined' && dashboardEntry(window.location.search) === 'payment';
  // O servidor e a assinatura do Firestore devem confirmar a conclusão antes de sair.
  useEffect(() => {
    if (savedId && savedId === businessId && business?.initialSetupPending === false) {
      router.replace(afterPayment ? paymentReturn : '/dash');
    }
  }, [savedId, businessId, business?.initialSetupPending, afterPayment, router]);
  const directTab = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('aba');
  const tour = usePageTour(userDocRef, userData, 'settingsTourDone', {
    autoStart: !bizLoading && !configuring && !afterPayment && !directTab,
  });
  const tourSteps: TourStep[] = useMemo(() => [
    { title: 'Conheça as Configurações ⚙️', text: `Aqui você ajusta seus dados, a identidade ${vocab.daEmpresa} e a conexão com o Google. Vamos passar pelas 3 áreas em 1 minuto.` },
    { target: 's-tabs', title: 'Três áreas', text: 'Perfil (seus dados e plano), Empresa (identidade e links) e Google (conexão com o Maps). Troque de área tocando nas abas.', onEnter: () => setSettingsTab('perfil') },
    { target: 's-plan', title: 'Seu plano', text: 'Veja o plano ativo e faça upgrade quando quiser. Se pagou com outro e-mail ou precisa da garantia de 7 dias, as opções aparecem logo abaixo.', onEnter: () => setSettingsTab('perfil') },
    { target: 's-business', title: 'Identidade comercial', text: 'Nome da empresa, link da página pública, setor, cidade e UF. Atenção: ao mudar o link (slug), os links e QR Codes já divulgados podem deixar de funcionar.', onEnter: () => setSettingsTab('negocio') },
    { target: 's-google', title: 'Conexão com o Google', text: `Vincule o perfil ${vocab.daEmpresa} no Google Maps. Assim, todos os ${vocab.clientes} recebem o convite para avaliar no Google, independentemente da nota. No plano completo, a conexão também permite buscar avaliações.`, onEnter: () => setSettingsTab('google') },
    { target: 's-save', title: 'Salve suas alterações', text: 'Depois de editar, use este botão para guardar. Você pode rever este tour quando quiser em "Como funciona".' },
  ], [vocab]);

  // Estados dos Campos
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companySlug, setCompanySlug] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [city, setCity] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [state, setState] = useState('');
  const [googlePlaceId, setGooglePlaceId] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  
  // Estados para Busca e APIs Google
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isGoogleConnecting, setIsGoogleConnecting] = useState(false);
  const [isFetchingLocations, setIsFetchingLocations] = useState(false);
  const [googleLocations, setGoogleLocations] = useState<any[]>([]);
  
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (userData) setName(userData.name || '');
  }, [userData]);
  useEffect(() => {
    setCompanyName(biz.companyName || '');
    setCompanySlug(biz.companySlug || '');
    setBusinessType(biz.businessType || '');
    setCity(biz.city || '');
    setContactWhatsapp(biz.contactWhatsapp ? formatBrWhatsapp(biz.contactWhatsapp) : '');
    setState(biz.state || '');
    setGooglePlaceId(biz.googlePlaceId || '');
    setGoogleMapsUrl(biz.googleMapsUrl || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, business?.companyName, business?.companySlug, business?.googlePlaceId, business?.googleMapsUrl]);

  const isAgency = useMemo(() => {
    return biz.businessType === 'agencia';
  }, [business]);

  // Resgate de plano (comprou com outro e-mail)
  const [claimEmail, setClaimEmail] = useState('');
  const [claimCode, setClaimCode] = useState('');
  const [claimStep, setClaimStep] = useState<'email' | 'code'>('email');
  const [isClaiming, setIsClaiming] = useState(false);

  const claimFetch = async (path: string, body: object) => {
    const idToken = await user!.getIdToken();
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  };

  const handleClaimSend = async () => {
    if (!user || isClaiming) return;
    setIsClaiming(true);
    try {
      const { res, data } = await claimFetch('/api/billing/claim/request', { email: claimEmail });
      if (res.ok) {
        setClaimStep('code');
        toast({ title: "Verifique seu e-mail", description: "Se existir uma compra com esse e-mail, enviamos um código de 6 dígitos (vale 10 minutos)." });
      } else if (res.status === 429) {
        toast({ variant: "destructive", title: "Aguarde um pouco", description: `Tente de novo em ${Math.ceil((data.retryInSeconds || 60) / 60)} min.` });
      } else {
        toast({ variant: "destructive", title: "E-mail inválido", description: "Confira o e-mail usado na compra." });
      }
    } catch {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível enviar agora." });
    } finally { setIsClaiming(false); }
  };

  const handleClaimConfirm = async () => {
    if (!user || isClaiming) return;
    setIsClaiming(true);
    try {
      const { res, data } = await claimFetch('/api/billing/claim/confirm', { code: claimCode });
      if (res.ok) {
        toast({ title: "Plano ativado!", description: "Sua conta foi atualizada." });
        setClaimStep('email'); setClaimCode(''); setClaimEmail('');
      } else {
        const msg: Record<string, string> = {
          codigo_invalido: "Código incorreto.", codigo_expirado: "Código expirado. Peça um novo.",
          revisao_necessaria: "Precisamos conferir a compra. Seu plano foi mantido. Fale com o suporte e informe o número do pedido.",
          assinatura_encerrada: "Essa assinatura foi encerrada. Confira o pedido com o suporte.",
          tentativas: "Muitas tentativas. Peça um novo código.", sem_compra: "Nenhuma compra encontrada para esse e-mail.",
        };
        toast({ variant: "destructive", title: "Não foi possível ativar", description: msg[data.error] || "Tente novamente." });
      }
    } catch {
      toast({ variant: "destructive", title: "Erro", description: "Tente novamente." });
    } finally { setIsClaiming(false); }
  };

  // Garantia de 7 dias / pedido de reembolso
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [isRequestingRefund, setIsRequestingRefund] = useState(false);
  const [refundPending, setRefundPending] = useState(false);

  useEffect(() => {
    if (!db || !user) return;
    getDocs(query(collection(db, 'refund_requests'), where('uid', '==', user.uid), where('status', '==', 'pending'), limit(1)))
      .then((snap) => setRefundPending(!snap.empty))
      .catch(() => {});
  }, [db, user]);

  const handleRequestRefund = async () => {
    if (!user || isRequestingRefund) return;
    setIsRequestingRefund(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/refund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ reason: refundReason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok || data.error === 'ja_solicitado') {
        setRefundPending(true); setRefundOpen(false); setRefundReason('');
        toast({ title: "Pedido enviado", description: "Recebemos sua solicitação e vamos responder por e-mail em breve." });
      } else if (data.error === 'prazo_expirado') {
        toast({ variant: "destructive", title: "Prazo encerrado", description: "A garantia é de 7 dias após a contratação." });
      } else {
        throw new Error('fail');
      }
    } catch {
      toast({ variant: "destructive", title: "Não foi possível enviar", description: "Tente novamente ou fale com o suporte." });
    } finally {
      setIsRequestingRefund(false);
    }
  };

  const isPremiumUser = useMemo(() => {
    const status = userData?.membershipStatus;
    return status === 'gold' || status === 'enterprise' || status === 'trial' || status === 'pilot';
  }, [userData]);

  const isMapsLinkValid = useMemo(() => {
    if (!googleMapsUrl) return false;
    const url = googleMapsUrl.toLowerCase();
    return url.includes('review') || url.includes('writereview') || url.includes('placeid');
  }, [googleMapsUrl]);
  
  const membershipLabel = useMemo(() => {
    const status = userData?.membershipStatus;
    if (status === 'enterprise') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'EM TESTE';
    if (status === 'expired') return 'EXPIRADO';
    return 'SEM PLANO';
  }, [userData]);

  const handleSearchPlaces = async () => {
    if (!searchQuery.trim()) return;
    setIsSearchingPlaces(true);
    try {
      const results = await searchGooglePlaces(searchQuery, city || biz.city, state || biz.state);
      setSearchResults(results);
    } catch (err) {
      toast({ variant: "destructive", title: "Erro na busca" });
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const [manualLink, setManualLink] = useState('');
  const [isSavingLink, setIsSavingLink] = useState(false);

  // Salva na hora (sem depender do botão "Salvar Alterações" lá no topo).
  const handleSelectPlace = async (place: any) => {
    if (!user) return;
    if (place?.isMock) {
      toast({ variant: "destructive", title: "Busca do Google indisponível", description: "Use a opção de colar o link da sua empresa logo abaixo." });
      return;
    }
    try {
      const r = await saveGooglePlace(user, { placeId: place.place_id }, businessId);
      setGooglePlaceId(r.googlePlaceId || '');
      setGoogleMapsUrl(r.googleMapsUrl || '');
      setSearchResults([]);
      setSearchQuery('');
      toast({ title: "Empresa vinculada!", description: "O link do Google já foi salvo na sua conta." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: err?.message });
    }
  };

  const handleSaveManualLink = async () => {
    if (!user || !manualLink.trim() || isSavingLink) return;
    setIsSavingLink(true);
    try {
      const r = await saveGooglePlace(user, { url: manualLink.trim() }, businessId);
      setGooglePlaceId(r.googlePlaceId || '');
      setGoogleMapsUrl(r.googleMapsUrl || '');
      setManualLink('');
      toast({ title: "Link salvo!", description: r.googlePlaceId ? "Empresa identificada: o botão de avaliação e a busca automática já funcionam." : "O botão de avaliação no Google já usa este link. A busca automática de avaliações precisa da empresa selecionada na busca." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Não foi possível salvar o link", description: err?.message });
    } finally {
      setIsSavingLink(false);
    }
  };

  const handleUnlinkPlace = async () => {
    if (!user) return;
    try {
      await saveGooglePlace(user, { clear: true }, businessId);
      setGooglePlaceId('');
      setGoogleMapsUrl('');
      toast({ title: "Empresa desvinculada" });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao desvincular", description: err?.message });
    }
  };

  const handleConnectGoogle = async () => {
    if (!db || !user || isGoogleConnecting) return;
    setIsGoogleConnecting(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/business.manage');
      provider.setCustomParameters({
        access_type: 'offline',
        prompt: 'consent'
      });

      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = credential?.accessToken;
      
      if (!businessId) throw new Error('Cadastre sua empresa antes de conectar o Google.');
      const userRef = doc(db, 'businesses', businessId);
      await updateDoc(userRef, {
        googleConnected: true,
        lastGoogleSync: serverTimestamp()
      });

      if (accessToken) {
        setIsFetchingLocations(true);
        const accResult = await listGoogleBusinessAccounts(accessToken);
        if (accResult.success && accResult.accounts.length > 0) {
          // Pega a primeira conta (geralmente a conta pessoal)
          const account = accResult.accounts[0];
          const locResult = await listGoogleBusinessLocations(account.name, accessToken);
          if (locResult.success) {
            setGoogleLocations(locResult.locations);
          }
        }
        setIsFetchingLocations(false);
      }

      toast({ 
        title: "Google Conectado!", 
        description: "Sua conta agora tem permissão para gerir o Perfil da Empresa." 
      });
    } catch (error: any) {
      console.error("Erro ao conectar Google:", error);
      toast({ 
        variant: "destructive", 
        title: "Erro na Conexão", 
        description: "Não foi possível vincular sua conta Google agora." 
      });
    } finally {
      setIsGoogleConnecting(false);
      setIsFetchingLocations(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!user || !db || !userData) return;
    setIsSaving(true);

    const oldSlug = biz.companySlug;
    const newSlug = normalizeSlugInput(companySlug.trim());
    const isSlugChanging = newSlug !== oldSlug && newSlug !== '';

    try {
      if (isSlugChanging) {
        if (!isPremiumUser) {
          throw new Error("A alteração de link personalizado está disponível apenas nos planos Proova AI mensal e anual.");
        }
        // Atômica; o link antigo redireciona para o novo e a página pública acompanha.
        if (!businessId) throw new Error('Cadastre sua empresa antes.');
        await changeCompanySlug(db, user.uid, businessId, oldSlug, newSlug);
      }
      const batch = writeBatch(db);

      const waNormalized = contactWhatsapp.trim() ? normalizeBrWhatsapp(contactWhatsapp) : null;
      if (contactWhatsapp.trim() && !waNormalized) throw new Error(`WhatsApp inválido. Informe com DDD, por exemplo ${WHATSAPP_EXAMPLE}.`);

      const userUpdate = {
        companyName: companyName.trim(),
        companySlug: newSlug || oldSlug,
        businessType,
        city: city.trim(),
        contactWhatsapp: waNormalized || '',
        state: state.trim().toUpperCase(),
        googlePlaceId: googlePlaceId.trim(),
        googleMapsUrl: googleMapsUrl.trim(),
        updatedAt: serverTimestamp()
      };

      batch.update(doc(db, 'users', user.uid), { name: name.trim(), updatedAt: serverTimestamp() });
      if (businessId) batch.update(doc(db, 'businesses', businessId), userUpdate);
      await batch.commit();
      
      toast({ title: "Configurações Salvas!", description: "Seu perfil foi atualizado com sucesso." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao Salvar", description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const draft = useSetupDraft(
    db, needsSetup && user ? user.uid : null, businessId,
    userData?.id === user?.uid ? userData?.initialSetupDraft : undefined
  );
  const newBizName = configuring ? draft.fields.name ?? '' : extraBizName;
  const newBizType = configuring ? draft.fields.type ?? 'clinica' : extraBizType;
  const newBizSlug = normalizeSlugInput(slugifyCompany(newBizName));
  const nameRequirement = `Use pelo menos ${SLUG_MIN} caracteres para gerar o link público. Só contam letras, números e hífens.`;
  const nameError = newBizName.trim().length > 80
    ? 'Use no máximo 80 caracteres no nome da empresa.'
    : newBizSlug.length < SLUG_MIN ? nameRequirement : validateSlug(newBizSlug);

  const handleCreateBusiness = async () => {
    if (!user || isCreatingBiz || nameError) return;
    setCreateBizError('');
    const nm = newBizName.trim();
    const slug = newBizSlug;
    setIsCreatingBiz(true);
    try {
      let r = await createBusiness(await user.getIdToken(), { companyName: nm, companySlug: slug, businessType: newBizType });
      // Nome já em uso: tenta com um sufixo curto em vez de travar a pessoa.
      if ('error' in r && r.error === 'slug_taken') r = await createBusiness(await user.getIdToken(), { companyName: nm, companySlug: `${slug}-${Math.random().toString(36).slice(2, 5)}`, businessType: newBizType });
      if ('error' in r) {
        const msg = r.error === 'limit' ? `Seu plano permite ${r.max ?? maxBiz} ${(r.max ?? maxBiz) === 1 ? 'empresa' : 'empresas'}.` : r.error === 'slug_taken' ? 'Esse nome já está em uso. Tente outro.' : (r.message || 'Não foi possível criar a empresa agora.');
        throw new Error(msg);
      }
      if (configuring) {
        setSetupId(r.id);
        return;
      }
      await switchBusiness(r.id).catch(() => {});
      setNewBizName(''); setNewBizOpen(false);
      toast({ title: "Empresa criada!", description: "Agora complete os dados dela abaixo." });
    } catch (err: any) {
      setCreateBizError(err.message || 'Não foi possível criar a empresa agora. Tente novamente.');
    } finally {
      setIsCreatingBiz(false);
    }
  };

  const handleSelectGoogleLocation = (loc: any) => {
    if (loc.placeId) {
      setGooglePlaceId(loc.placeId);
      setGoogleMapsUrl(`https://search.google.com/local/writereview?placeid=${loc.placeId}`);
      toast({ title: "Local Selecionado", description: "Clique em salvar para confirmar." });
    }
  };

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [user, authLoading, router]);

  if (!user || (setupId && !businessId) || authLoading || userDataLoading || bizLoading || !userData || userData.id !== user.uid || (business && business.ownerUid !== user.uid)) {
    return <SettingsSkeleton />;
  }

  const createBusinessForm = (
    <div className={configuring ? 'space-y-5' : 'space-y-4 p-4 rounded-2xl bg-muted/20'}>
      <div className="space-y-2">
        <Label htmlFor="new-business-name" className={configuring ? 'text-sm font-semibold' : 'text-[10px] font-black uppercase ml-1 opacity-60'}>Nome da empresa</Label>
        <Input
          id="new-business-name"
          aria-describedby="new-business-hint"
          aria-invalid={!!newBizName && !!nameError}
          disabled={isCreatingBiz}
          value={newBizName}
          maxLength={80}
          onChange={(e) => {
            if (configuring) draft.edit({ name: e.target.value });
            else setNewBizName(e.target.value);
            setCreateBizError('');
          }}
          placeholder="Ex.: Clínica Bela Vida"
          className="h-12 rounded-xl bg-background font-bold text-sm"
        />
        <p id="new-business-hint" aria-live="polite" className="ml-1 text-xs text-muted-foreground break-words">
          {nameError || createBizError || nameRequirement}
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-business-type" className={configuring ? 'text-sm font-semibold' : 'text-[10px] font-black uppercase ml-1 opacity-60'}>Setor de atuação</Label>
        <Select value={newBizType} disabled={isCreatingBiz} onValueChange={type => {
          if (!type) return;
          if (configuring) draft.edit({ type });
          else setNewBizType(type);
        }}>
          <SelectTrigger id="new-business-type" className="h-12 rounded-xl bg-background font-bold text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>{BUSINESS_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.emoji} {t.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button disabled={isCreatingBiz || !!nameError} onClick={handleCreateBusiness} className={configuring ? 'h-12 w-full rounded-xl bg-gradient-to-r from-[#f36a0b] to-[#ffa33b] font-bold text-black' : 'h-12 rounded-xl font-black uppercase tracking-widest text-[10px] gap-2'}>
          {isCreatingBiz ? <Loader2 className="animate-spin w-4 h-4" /> : <Building2 className="w-4 h-4" />} Criar empresa
        </Button>
        {businesses.length > 0 && <Button variant="ghost" disabled={isCreatingBiz} onClick={() => setNewBizOpen(false)} className="h-12 rounded-xl text-[10px] font-black uppercase">Cancelar</Button>}
      </div>
    </div>
  );

  if (configuring) {
    return (
      <div className="min-h-screen font-body text-foreground dark:bg-[radial-gradient(ellipse_at_top_left,#27170c,transparent_55%)]">
        <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:h-20 sm:px-8">
          <div className="relative h-14 w-44">
            <Image src="/logo-proovaai-whitemode.png" alt="Proova AI" fill className="object-contain object-left dark:hidden" priority />
            <Image src="/logo-proovaai-darkmode.png" alt="Proova AI" fill className="hidden object-contain object-left dark:block" priority />
          </div>
          <ThemeToggle />
        </header>
        <FirstBusinessSetup
          key={user.uid + ':' + (business?.id ?? 'new')}
          draft={draft}
          business={business}
          user={user}
          onSaved={() => { if (business) setSavedId(business.id); }}
        >
          {createBusinessForm}
        </FirstBusinessSetup>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/20 flex flex-col font-body text-foreground overflow-x-hidden">
      {tour.open && <OnboardingTour steps={tourSteps} onFinish={tour.finish} />}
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
          <ThemeToggle className="flex border-none bg-transparent shadow-none hover:bg-transparent" />
        </div>
      </header>

      <AppSideMenu companySlug={biz.companySlug} open={isMenuOpen} onOpenChange={setIsMenuOpen} toggleRef={toggleButtonRef} companyName={biz.companyName} membershipLabel={membershipLabel} isAdmin={userData?.isAdmin === true} />

      <main className="flex-1 p-4 md:p-8 space-y-6 md:space-y-8 max-w-5xl mx-auto w-full pt-24 md:pt-32 pb-20">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold font-headline tracking-tight flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-primary/10 text-primary shadow-inner shrink-0">
                <Settings className="w-6 h-6" />
              </div>
              Configurações
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground font-medium">Gerencie sua identidade comercial e integrações estratégicas.</p>
            <button type="button" onClick={tour.start} className="mt-1 text-[10px] font-black uppercase tracking-widest text-primary hover:underline">Como funciona</button>
          </div>
          <Button data-tour="s-save" onClick={handleSaveSettings} disabled={isSaving} className="w-full md:w-auto h-14 px-10 rounded-2xl font-black uppercase tracking-widest gap-2 shadow-xl bg-primary hover:bg-primary/90 text-white transition-all active:scale-95">
             {isSaving ? <Loader2 className="animate-spin w-4 h-4" /> : <Save className="w-4 h-4" />} Salvar Alterações
          </Button>
        </header>

        <Tabs value={settingsTab} onValueChange={setSettingsTab} className="w-full">
           <TabsList data-tour="s-tabs" className="bg-surface border rounded-2xl h-auto p-1.5 gap-1 mb-8 shadow-sm flex flex-wrap md:flex-row md:h-16">
              <TabsTrigger value="perfil" className="flex-1 min-w-[90px] rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest gap-2 py-3 data-[state=active]:bg-primary/5 data-[state=active]:text-primary transition-all">
                 <User className="w-3.5 h-3.5 md:w-4 md:h-4" /> Perfil
              </TabsTrigger>
              <TabsTrigger value="negocio" className="flex-1 min-w-[90px] rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest gap-2 py-3 data-[state=active]:bg-primary/5 data-[state=active]:text-primary transition-all">
                 <Building2 className="w-3.5 h-3.5 md:w-4 md:h-4" /> Empresa
              </TabsTrigger>
              <TabsTrigger value="google" className="flex-1 min-w-[90px] rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest gap-2 py-3 data-[state=active]:bg-primary/5 data-[state=active]:text-primary transition-all">
                 <MapPinned className="w-3.5 h-3.5 md:w-4 md:h-4" /> Google
              </TabsTrigger>
           </TabsList>

           <TabsContent value="perfil" className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 outline-none">
              <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                 <CardHeader className="p-6 md:p-8 pb-4">
                    <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Fingerprint className="w-5 h-5 text-primary" /> Dados do Usuário</CardTitle>
                    <CardDescription className="text-xs font-medium">Informações básicas da sua conta de acesso.</CardDescription>
                 </CardHeader>
                 <CardContent className="p-6 md:p-8 pt-4 space-y-6">
                    <div className="grid md:grid-cols-2 gap-6 md:gap-8">
                       <div className="space-y-3">
                          <Label className="text-[10px] font-black uppercase ml-1 opacity-60 flex items-center gap-2">Seu Nome Completo <TooltipProvider><Tooltip><TooltipTrigger><Info className="w-3 h-3" /></TooltipTrigger><TooltipContent><p className="text-[10px] font-bold">Como você será chamado no suporte.</p></TooltipContent></Tooltip></TooltipProvider></Label>
                          <div className="relative group">
                             <User className="absolute left-4 top-3.5 h-4 w-4 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                             <Input value={name} onChange={(e) => setName(e.target.value)} className="h-12 pl-11 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 font-bold transition-all text-sm" placeholder="Seu Nome" />
                          </div>
                       </div>
                       <div className="space-y-3">
                          <Label className="text-[10px] font-black uppercase ml-1 opacity-60">E-mail de Acesso (Não alterável)</Label>
                          <div className="relative opacity-60">
                             <Mail className="absolute left-4 top-3.5 h-4 w-4 text-muted-foreground/40" />
                             <Input value={userData?.email} disabled className="h-12 pl-11 rounded-xl bg-muted/40 cursor-not-allowed font-bold text-sm" />
                          </div>
                          <p className="text-[9px] text-muted-foreground italic ml-1 leading-tight">O e-mail é sua chave única e não pode ser modificado por segurança.</p>
                       </div>
                    </div>
                 </CardContent>
              </Card>

              <Card data-tour="s-plan" className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-primary/5 ring-1 ring-primary/10">
                 <CardContent className="p-6 md:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
                       <div className="p-4 rounded-3xl bg-primary text-white shadow-lg shadow-primary/20 shrink-0">
                          <Shield className="w-6 h-6" />
                       </div>
                       <div>
                          <p className="text-sm font-black uppercase tracking-tight">Status do Plano: <span className="text-primary">{membershipLabel}</span></p>
                          <p className="text-xs text-muted-foreground font-medium">Sua conta possui acesso {userData?.membershipStatus === 'base' ? 'limitado' : 'premium'} aos recursos estratégicos.</p>
                          {(() => {
                            if (!['starter', 'gold', 'enterprise'].includes(userData?.membershipStatus)) return null;
                            const renewal = renewalDate(userData);
                            if (!renewal || renewal.ms <= Date.now()) return null;
                            const { ms, estimated } = renewal;
                            const date = new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'America/Fortaleza' });
                            const days = daysUntilRenewal(ms);
                            return (
                              <p className="text-xs font-bold mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1">
                                <Clock className="w-3.5 h-3.5" />
                                {estimated ? 'Renovação prevista' : 'Próxima renovação'}: {date}{days >= 0 && days <= 30 ? ` (${days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`})` : ''}
                              </p>
                            );
                          })()}
                       </div>
                    </div>
                    <Button variant="outline" onClick={() => router.push('/pricing')} className="w-full sm:w-auto h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px] border-primary/20 text-primary hover:bg-primary hover:text-white transition-all shadow-sm">Ver Planos e Upgrade</Button>
                 </CardContent>
              </Card>

              {aiUsage && (() => {
                const pct = aiUsage.limit ? Math.min(100, Math.round((aiUsage.used / aiUsage.limit) * 100)) : 0;
                const days = Math.max(0, Math.ceil((aiUsage.resetAt - Date.now()) / 86400000));
                const resetLabel = new Date(aiUsage.resetAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', timeZone: 'America/Fortaleza' });
                const high = pct >= 80;
                return (
                  <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                    <CardHeader className="p-6 md:p-8 pb-4">
                      <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Sparkles className="w-5 h-5 text-primary" /> Uso da IA</CardTitle>
                      <CardDescription className="text-xs font-medium">Respostas geradas pela IA neste mês (automáticas e ao regenerar). Cada resposta conta 1.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-6 md:p-8 pt-0 space-y-4">
                      <div className="flex items-end justify-between gap-4">
                        <p className="text-3xl md:text-4xl font-black tracking-tighter"><span className={high ? 'text-destructive' : 'text-primary'}>{aiUsage.used}</span><span className="text-muted-foreground text-lg font-bold"> / {aiUsage.limit}</span></p>
                        <p className="text-xs font-bold text-muted-foreground text-right">{aiUsage.remaining === 0 ? 'Limite atingido' : `${aiUsage.remaining} restante${aiUsage.remaining === 1 ? '' : 's'}`}<br /><span className="font-medium">Plano {aiUsage.plan}</span></p>
                      </div>
                      <div className="h-3 w-full rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={aiUsage.limit} aria-valuenow={aiUsage.used} aria-label="Uso mensal da IA">
                        <div className={`h-full rounded-full transition-all ${high ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-xs font-bold inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary px-3 py-1">
                        <Clock className="w-3.5 h-3.5" /> Renova em {resetLabel} ({days <= 1 ? 'amanhã' : `em ${days} dias`})
                      </p>
                      {high && <p className="text-xs text-muted-foreground font-medium">Quando o limite acaba, os depoimentos continuam chegando normalmente, só sem resposta automática da IA até a renovação. <button type="button" onClick={() => router.push('/pricing')} className="text-primary font-bold underline underline-offset-4">Ver planos</button></p>}
                    </CardContent>
                  </Card>
                );
              })()}

              {!['starter', 'gold', 'enterprise'].includes(userData?.membershipStatus) && (
                <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                   <CardHeader className="p-6 md:p-8 pb-4">
                      <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Mail className="w-5 h-5 text-primary" /> Pagou com outro e-mail?</CardTitle>
                      <CardDescription className="text-xs font-medium">Informe o e-mail usado na compra. Enviaremos um código para ele e, ao confirmar, o plano é ativado nesta conta.</CardDescription>
                   </CardHeader>
                   <CardContent className="p-6 md:p-8 pt-0 space-y-3">
                      {claimStep === 'email' ? (
                        <div className="flex flex-col sm:flex-row gap-3">
                          <Input type="email" value={claimEmail} onChange={(e) => setClaimEmail(e.target.value)} placeholder="e-mail da compra" className="h-12 rounded-xl bg-muted/20 border-transparent font-bold text-sm" />
                          <Button onClick={handleClaimSend} disabled={isClaiming || !claimEmail.includes('@')} className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px] gap-2">
                            {isClaiming && <Loader2 className="animate-spin w-4 h-4" />} Enviar código
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row gap-3">
                            <Input inputMode="numeric" maxLength={6} value={claimCode} onChange={(e) => setClaimCode(e.target.value.replace(/\D/g, ''))} placeholder="código de 6 dígitos" className="h-12 rounded-xl bg-muted/20 border-transparent font-black text-lg tracking-widest text-center" />
                            <Button onClick={handleClaimConfirm} disabled={isClaiming || claimCode.length !== 6} className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px] gap-2">
                              {isClaiming && <Loader2 className="animate-spin w-4 h-4" />} Ativar plano
                            </Button>
                          </div>
                          <button onClick={() => { setClaimStep('email'); setClaimCode(''); }} className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline">Usar outro e-mail / reenviar</button>
                        </div>
                      )}
                   </CardContent>
                </Card>
              )}

              {(userData?.membershipStatus === 'gold' || userData?.membershipStatus === 'enterprise' || userData?.membershipStatus === 'pilot') && (
                <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                   <CardHeader className="p-6 md:p-8 pb-4">
                      <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> Garantia de 7 dias</CardTitle>
                      <CardDescription className="text-xs font-medium">Não gostou? Você pode pedir o reembolso em até 7 dias após a contratação.</CardDescription>
                   </CardHeader>
                   <CardContent className="p-6 md:p-8 pt-0 space-y-4">
                      {refundPending ? (
                        <p className="text-xs font-bold text-primary">Seu pedido de reembolso está em análise. Você receberá a resposta por e-mail.</p>
                      ) : !refundOpen ? (
                        <Button variant="outline" onClick={() => setRefundOpen(true)} className="w-full sm:w-auto h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px]">Solicitar reembolso</Button>
                      ) : (
                        <div className="space-y-3">
                          <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Conte o motivo (opcional)</Label>
                          <Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} maxLength={500} rows={3} placeholder="Sua opinião nos ajuda a melhorar." className="rounded-xl bg-muted/20 border-transparent text-sm" />
                          <div className="flex flex-wrap gap-2">
                            <Button onClick={handleRequestRefund} disabled={isRequestingRefund} className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px] gap-2">
                              {isRequestingRefund && <Loader2 className="animate-spin w-4 h-4" />} Confirmar pedido
                            </Button>
                            <Button variant="ghost" onClick={() => setRefundOpen(false)} className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[9px]">Cancelar</Button>
                          </div>
                          <p className="text-[9px] text-muted-foreground italic ml-1">Ao confirmar, o reembolso será processado e o acesso ao plano pago será encerrado.</p>
                        </div>
                      )}
                   </CardContent>
                </Card>
              )}
           </TabsContent>

           <TabsContent value="negocio" className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 outline-none">
              <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                 <CardHeader className="p-6 md:p-8 pb-3">
                    <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Building2 className="w-5 h-5 text-primary" /> Suas empresas</CardTitle>
                    <CardDescription className="text-xs font-medium">
                      {businesses.length === 0 ? 'Depois de criar a empresa, complete a localização e escolha se quer vincular o Google Maps.' : `${businesses.length} de ${maxBiz} ${maxBiz === 1 ? 'empresa' : 'empresas'} no seu plano.`}
                    </CardDescription>
                 </CardHeader>
                 <CardContent className="p-6 md:p-8 pt-2 space-y-4">
                    {businesses.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {businesses.map((b) => (
                          <button key={b.id} type="button" onClick={() => switchBusiness(b.id)}
                            className={cn("px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wide border transition-all",
                              b.id === businessId ? "bg-primary text-primary-foreground border-primary shadow-md" : "bg-muted/20 border-transparent hover:border-primary/30")}>
                            {b.companyName}
                          </button>
                        ))}
                      </div>
                    )}
                    {(businesses.length === 0 || newBizOpen) ? (
                      createBusinessForm
                    ) : businesses.length < maxBiz ? (
                      <Button variant="outline" onClick={() => { setCreateBizError(''); setNewBizOpen(true); }} className="h-11 rounded-xl text-[10px] font-black uppercase tracking-widest">+ Nova empresa</Button>
                    ) : (
                      <div className="p-4 rounded-2xl bg-primary/5 text-xs font-medium flex flex-wrap items-center justify-between gap-3">
                        <span>Você atingiu o limite de {maxBiz} {maxBiz === 1 ? 'empresa' : 'empresas'} do seu plano.{maxBiz < 5 ? ' O plano Proova AI (mensal ou anual) permite até 5.' : ''}</span>
                        {maxBiz < 5 && <Button size="sm" onClick={() => router.push('/pricing')} className="rounded-xl text-[10px] font-black uppercase">Ver planos</Button>}
                      </div>
                    )}
                 </CardContent>
              </Card>
              {businesses.length > 0 && (<>
              <Card data-tour="s-business" className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                 <CardHeader className="p-6 md:p-8 pb-4">
                    <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Building2 className="w-5 h-5 text-primary" /> Identidade Comercial</CardTitle>
                    <CardDescription className="text-xs font-medium">Como sua empresa é vista na web e seus links oficiais.</CardDescription>
                 </CardHeader>
                 <CardContent className="p-6 md:p-8 pt-4 space-y-10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10">
                       <div className="space-y-8">
                          <div className="space-y-3">
                             <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Nome da Empresa</Label>
                             <div className="relative group">
                                <Building2 className="absolute left-4 top-3.5 h-4 w-4 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="h-12 pl-11 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 font-bold transition-all text-sm" />
                             </div>
                          </div>
                          
                          <div className="space-y-3">
                             <div className="flex items-center justify-between ml-1">
                                <Label className="text-[10px] font-black uppercase opacity-60 flex items-center gap-2">Link da Bio (Slug) <Link2 className="w-3 h-3" /></Label>
                                {!isPremiumUser && <Badge variant="secondary" className="text-[8px] font-black bg-primary/10 text-primary border-none px-1.5 h-4">PROOVA AI</Badge>}
                             </div>
                             <div className={cn(
                               "flex items-center gap-1 bg-muted/20 rounded-xl px-3 border border-transparent focus-within:ring-2 focus-within:ring-primary/20 transition-all",
                               !isPremiumUser && "opacity-60 grayscale cursor-not-allowed bg-muted/40"
                             )}>
                                <span className="text-[9px] md:text-[10px] font-black opacity-40 uppercase tracking-tighter shrink-0">
                                   <span className="hidden xs:inline">useproovaai.com.br</span>/pp/
                                </span>
                                <input 
                                  disabled={!isPremiumUser}
                                  value={companySlug} 
                                  onChange={(e) => setCompanySlug(normalizeSlugInput(e.target.value))} maxLength={40} 
                                  className="h-12 flex-1 bg-transparent border-none focus:ring-0 text-sm font-black text-primary tracking-tight min-w-0" 
                                  placeholder="nome-da-empresa"
                                />
                             </div>
                             <div className="p-4 rounded-2xl bg-muted/30 border border-muted-foreground/10 space-y-1.5 overflow-hidden">
                                <p className="text-[9px] font-black uppercase opacity-40">Visualização do Link:</p>
                                <p className="text-[10px] md:text-[11px] font-bold text-primary truncate">https://www.useproovaai.com.br/pp/{companySlug || 'seu-link'}</p>
                             </div>
                          </div>
                       </div>

                       <div className="space-y-8">
                          <div className="space-y-3">
                             <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Setor de Atuação</Label>
                             <Select value={businessType} onValueChange={setBusinessType}>
                                <SelectTrigger className="h-12 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 font-bold text-xs shadow-none">
                                   <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl border-primary/10">
                                   {BUSINESS_TYPES.map((t) => <SelectItem key={t.value} value={t.value} className="font-medium text-xs">{t.emoji} {t.label}</SelectItem>)}
                                </SelectContent>
                             </Select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                             <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Cidade</Label>
                                <div className="relative group">
                                   <MapPin className="absolute left-4 top-3.5 h-4 w-4 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                                   <Input value={city} onChange={(e) => setCity(e.target.value)} className="h-12 pl-11 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 font-bold text-xs" />
                                </div>
                             </div>
                             <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Estado (UF)</Label>
                                <Input value={state} maxLength={2} onChange={(e) => setState(e.target.value.toUpperCase())} className="h-12 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 font-black text-xs uppercase text-center" placeholder="SP" />
                             </div>
                          </div>

                          <div className="space-y-3">
                             <Label className="text-[10px] font-black uppercase ml-1 opacity-60">WhatsApp de contato {vocab.daEmpresa}</Label>
                             <WhatsappInput value={contactWhatsapp} onValueChange={setContactWhatsapp} className="h-12 rounded-xl bg-muted/20 border-transparent font-bold" />
                             <p className="text-[10px] text-muted-foreground font-medium ml-1">Quem deixou uma crítica pode falar com você ou sua equipe por este número e também avaliar no Google. A IA pode incluir o número na resposta sugerida.</p>
                          </div>
                          
                          <Alert variant="destructive" className="bg-destructive/5 border-destructive/20 rounded-2xl animate-in fade-in zoom-in duration-500 w-full overflow-hidden">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-1" />
                            <div className="flex-1 min-w-0">
                               <AlertTitle className="text-[10px] font-black uppercase tracking-tight">Aviso de Localização</AlertTitle>
                               <AlertDescription className="text-[10px] leading-relaxed font-medium block whitespace-normal break-words">
                                 Ao alterar a cidade ou estado, use a busca na aba <b>Google</b> para revincular sua empresa corretamente.
                               </AlertDescription>
                            </div>
                          </Alert>
                       </div>
                    </div>
                 </CardContent>
              </Card>
              </>)}
           </TabsContent>

           <TabsContent value="google" className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 outline-none">
              <Card data-tour="s-google" className="rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
                 <CardHeader className="p-6 md:p-8 pb-4">
                    <CardTitle className="text-base md:text-lg font-black uppercase tracking-tight flex items-center gap-2"><Globe className="w-5 h-5 text-primary" /> Avaliações no Google</CardTitle>
                    <CardDescription className="text-xs font-medium">Conecte seu perfil do Google Maps para convidar clientes a avaliar e para ler e responder às avaliações.</CardDescription>
                 </CardHeader>
                 <CardContent className="p-6 md:p-8 pt-4 space-y-10">
                    <div className="p-6 rounded-[2rem] bg-muted/5 border-2 border-dashed border-muted-foreground/10 flex flex-col sm:flex-row items-center justify-between gap-6 md:gap-8 relative overflow-hidden group">
                       <div className="flex items-center gap-4 text-center sm:text-left relative z-10">
                          <div className="shrink-0 p-4 bg-white dark:bg-zinc-900 rounded-2xl shadow-lg border border-border/50">
                             <svg className="w-8 h-8" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                             </svg>
                          </div>
                          <div>
                             <p className="text-sm font-black uppercase tracking-tight">Vínculo com Google</p>
                             <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Permissão para gestão do GBP</p>
                          </div>
                       </div>
                       
                       {biz.googleConnected ? (
                         <div className="flex items-center gap-2 bg-green-500/10 text-green-600 px-4 py-2 rounded-full border border-green-500/20 animate-in zoom-in duration-500">
                            <BadgeCheck className="w-5 h-5 fill-green-500/10" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Conectado</span>
                         </div>
                       ) : (
                         <Button 
                           onClick={handleConnectGoogle} 
                           disabled={isGoogleConnecting}
                           className="w-full sm:w-auto h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[9px] bg-foreground text-background hover:opacity-90 shadow-lg"
                         >
                            {isGoogleConnecting ? <Loader2 className="animate-spin w-4 h-4" /> : (
                              <>
                                <span className="hidden sm:inline">Conectar meu Perfil Google Meu Negócio</span>
                                <span className="sm:hidden">Conectar Perfil Google</span>
                              </>
                            )}
                         </Button>
                       )}
                    </div>

                    <div className="p-6 rounded-[2rem] bg-primary/5 border-2 border-dashed border-primary/20 flex flex-col sm:flex-row items-center gap-6 md:gap-8 relative overflow-hidden group">
                       <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-primary/10 transition-colors" />
                       <div className="shrink-0 p-5 bg-white dark:bg-zinc-900 rounded-3xl shadow-xl border-2 border-primary/10 relative z-10 transition-transform group-hover:scale-110">
                          <MapPin className="w-10 h-10 text-primary drop-shadow-[0_0_8px_rgba(249,115,22,0.4)]" />
                       </div>
                       <div className="flex-1 space-y-2 text-center sm:text-left relative z-10">
                          <p className="text-base font-black uppercase tracking-tight">Vincular Localização</p>
                          <p className="text-xs text-muted-foreground leading-relaxed font-medium">Depois de enviar o depoimento, todo cliente (qualquer nota) pode optar por avaliar também no Google, sem filtro por nota. Selecione ou pesquise sua empresa abaixo para ativar o convite.</p>
                       </div>
                    </div>

                    {googleLocations.length > 0 && (
                      <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-500">
                        <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Empresas Localizadas na sua Conta Google:</Label>
                        <div className="grid gap-3">
                          {googleLocations.map((loc: any) => (
                            <div key={loc.name} onClick={() => handleSelectGoogleLocation(loc)} className={cn(
                              "p-4 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between group",
                              googlePlaceId === loc.placeId ? "bg-primary/5 border-primary" : "bg-muted/10 border-transparent hover:border-primary/20"
                            )}>
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-lg bg-background flex items-center justify-center shadow-sm"><MapPin className="w-5 h-5 text-primary" /></div>
                                <div><p className="font-black text-xs uppercase">{loc.title}</p><p className="text-[10px] text-muted-foreground truncate max-w-[250px]">{loc.storefrontAddress?.addressLines?.join(', ') || 'Endereço não disponível'}</p></div>
                              </div>
                              {googlePlaceId === loc.placeId && <CheckCircle2 className="w-5 h-5 text-primary" />}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-6 pt-4">
                      {(googlePlaceId || googleMapsUrl) ? (
                        <div className="p-5 rounded-2xl bg-green-500/5 border border-green-500/20 flex items-center justify-between gap-3 group animate-in zoom-in duration-300">
                           <div className="flex items-center gap-4 min-w-0 flex-1">
                              <div className="p-3 rounded-xl bg-green-500/10 text-green-600 shrink-0"><MapPin className="w-6 h-6" /></div>
                              <div className="min-w-0">
                                 <p className="text-[10px] font-black uppercase text-green-600 tracking-widest leading-none mb-1">Empresa Vinculada</p>
                                 <p className="text-sm font-black uppercase tracking-tight">{biz.companyName}</p>
                                 <p className="text-[10px] text-muted-foreground font-mono opacity-60 truncate">{googlePlaceId || googleMapsUrl}</p>
                              </div>
                           </div>
                           <div className="flex gap-2 shrink-0">
                             <Button variant="ghost" onClick={handleUnlinkPlace} className="text-destructive hover:bg-destructive/10 text-[9px] font-black uppercase tracking-widest h-8 px-3 rounded-lg">Desvincular</Button>
                           </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                           <div className="relative group">
                              <Search className="absolute left-4 top-4 h-5 w-5 text-muted-foreground/40 group-focus-within:text-primary transition-colors" />
                              <Input 
                                placeholder="Digite o nome da sua empresa no Google Maps..." 
                                value={searchQuery} 
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSearchPlaces()}
                                className="h-14 pl-12 pr-12 rounded-2xl bg-muted/20 border-transparent focus:ring-primary/20 font-bold text-sm"
                              />
                              <Button 
                                size="sm" 
                                variant="ghost" 
                                onClick={handleSearchPlaces}
                                disabled={isSearchingPlaces || !searchQuery.trim()}
                                className="absolute right-2 top-2 h-10 w-10 rounded-xl hover:bg-primary/10 text-primary"
                              >
                                {isSearchingPlaces ? <Loader2 className="animate-spin w-4 h-4" /> : <Navigation className="w-5 h-5" />}
                              </Button>
                           </div>

                           <div className="grid gap-3">
                              {searchResults.map((place) => (
                                <Card 
                                  key={place.place_id} 
                                  className="border-2 border-transparent hover:border-primary/20 cursor-pointer transition-all bg-muted/10 group active:scale-[0.98]"
                                  onClick={() => handleSelectPlace(place)}
                                >
                                  <div className="p-4 flex items-center justify-between">
                                    <div className="flex items-center gap-4 min-w-0">
                                       <div className="p-2.5 rounded-xl bg-background group-hover:bg-primary/10 transition-colors shrink-0 shadow-sm"><MapPin className="w-5 h-5 text-muted-foreground group-hover:text-primary" /></div>
                                       <div className="min-w-0">
                                          <p className="text-xs font-black uppercase truncate">{place.name}</p>
                                          <p className="text-[10px] text-muted-foreground truncate opacity-70 font-medium">{place.address}</p>
                                       </div>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-30 group-hover:translate-x-1 group-hover:opacity-100 transition-all shrink-0" />
                                  </div>
                                </Card>
                              ))}
                              {isSearchingPlaces && (
                                <div className="py-12 text-center animate-pulse">
                                   <Loader2 className="animate-spin w-8 h-8 text-primary mx-auto mb-3" />
                                   <p className="text-[10px] font-black uppercase text-muted-foreground tracking-[0.2em]">Consultando Google Satélite...</p>
                                </div>
                              )}
                           </div>

                           <div className="space-y-3 rounded-2xl border border-dashed border-primary/20 bg-primary/5 p-4">
                             <p className="text-xs font-black uppercase tracking-tight">Não encontrou sua empresa?</p>
                             <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">
                               Se o estabelecimento é novo e ainda não aparece na busca, cole aqui o link de avaliação do seu perfil no Google
                               (no Google Meu Negócio, use "Pedir avaliações" e copie o link).
                             </p>
                             <div className="flex flex-col sm:flex-row gap-2">
                               <Input
                                 placeholder="https://g.page/r/... ou https://maps.app.goo.gl/..."
                                 value={manualLink}
                                 onChange={(e) => setManualLink(e.target.value)}
                                 onKeyDown={(e) => e.key === 'Enter' && handleSaveManualLink()}
                                 className="h-12 rounded-xl bg-background text-sm font-medium"
                               />
                               <Button onClick={handleSaveManualLink} disabled={isSavingLink || !manualLink.trim()} className="h-12 rounded-xl font-black uppercase tracking-widest text-[10px] shrink-0">
                                 {isSavingLink ? <Loader2 className="animate-spin w-4 h-4" /> : 'Salvar link'}
                               </Button>
                             </div>
                           </div>
                        </div>
                      )}
                    </div>

                    <Card className="rounded-[2rem] border-none bg-muted/20 p-8">
                       <div className="flex items-start gap-6">
                          <div className="p-3 rounded-2xl bg-primary/10 text-primary shrink-0"><ShieldCheck className="w-6 h-6" /></div>
                          <div className="space-y-3">
                             <h4 className="text-sm font-black uppercase tracking-widest">Como funciona</h4>
                             <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                                Ao selecionar sua empresa, vinculamos o <b>Place ID</b> oficial do seu perfil. Com isso, o link de coleta mostra a todos os clientes, de qualquer nota, o convite opcional para avaliar também no Google, e o Proova passa a ler as avaliações públicas para você responder. Não filtramos por nota e não prometemos posição nas buscas.
                             </p>
                          </div>
                       </div>
                    </Card>
                 </CardContent>
              </Card>
           </TabsContent>
        </Tabs>
      </main>

      <footer className="py-12 border-t mt-auto text-center flex flex-col items-center gap-6">
        <div className="relative w-[180px] h-[60px] opacity-30 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-500">
          <Image src="/logo-proovaai-whitemode.png" alt="Logo Gray" fill className="object-contain dark:hidden" />
          <Image src="/logo-proovaai-darkmode.png" alt="Logo Gray" fill className="object-contain hidden dark:block" />
        </div>
        <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-black opacity-50">© 2026 Proova - Gestão Estratégica</p>
      </footer>
    </div>
  );
}
