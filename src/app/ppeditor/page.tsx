'use client';

import { vocabFor, capFirst } from '@/lib/business';
import { sanitizeHtml } from '@/lib/safe-html';
import { AppSideMenu } from '@/components/app-menu';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { 
  ArrowLeft, 
  Save, 
  Loader2, 
  Star, 
  MessageSquare,
  Check,
  User,
  Monitor,
  CheckCircle2,
  Upload,
  Palette,
  LayoutGrid,
  Play,
  Layout,
  Trash2,
  Globe,
  Info,
  LogOut,
  TrendingUp,
  Inbox,
  Gem,
  Sun,
  Moon,
  Type,
  Plus,
  ArrowRight,
  Lock,
  Sparkles,
  Pipette,
  Clock,
  ChevronDown,
  Handshake,
  X,
  MessageCircle,
  Link2,
  Bell,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Eye,
  FileVideo,
  Settings,
  LayoutGrid as LayoutGridIcon,
  BarChart3,
  Headphones,
  ImageIcon,
  Menu,
  CircleHelp
} from 'lucide-react';
import { OnboardingTour, type TourStep } from '@/components/onboarding-tour';
import { usePageTour } from '@/hooks/use-page-tour';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetTrigger, 
  SheetDescription,
  SheetClose
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { useUser, useFirestore, useDoc, useCollection, useStorage, useAuth } from '@/firebase';
import { 
  doc, 
  collection, 
  query, 
  where, 
  serverTimestamp, 
  getDoc, 
  writeBatch 
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { toast } from '@/hooks/use-toast';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Slider } from '@/components/ui/slider';
import Cropper from 'react-easy-crop';
import { useTheme } from 'next-themes';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageSkeleton } from '@/components/page-skeleton';
import { StudioPanel } from '@/components/studio-panel';
import { type StudioData, defaultStudio, normalizeStudio, MIN_PROOVA_RATINGS } from '@/lib/studio';
import { normalizeBrWhatsapp, formatBrWhatsapp, WHATSAPP_EXAMPLE } from '@/lib/whatsapp';
import { WhatsappInput } from '@/components/whatsapp-input';
import { ppCaps, ppPlanOf } from '@/lib/pp-plans';
import { normalizeSlugInput, validateSlug } from '@/lib/slug';
import { SITE_URL } from '@/lib/site';
import { changeCompanySlug } from '@/lib/slug-client';
import { useActiveBusiness } from '@/hooks/use-business';
import { useUnsavedGuard } from '@/hooks/use-unsaved-guard';
import { buildPPPayload, validateLogoFile, readVideoDuration, isOwnPPMedia, LOGO_MAX_VIDEO_SECONDS } from '@/lib/pp-save';
import { ThemeToggle } from '@/components/theme-toggle';

type LayoutType = 'grid' | 'mural' | 'carousel' | 'popup';

interface CustomSection {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  buttonText: string;
  buttonUrl: string;
  variant: 'light' | 'dark' | 'accent';
}

const RichTextEditor = ({ value, onChange, placeholder, className, allowColor }: { value: string, onChange: (val: string) => void, placeholder?: string, className?: string, allowColor: boolean }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const colorInputRef = useRef<HTMLInputElement>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPos, setToolbarPos] = useState({ top: 0, left: 0 });
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (editorRef.current && !isFocused && value !== editorRef.current.innerHTML) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value, isFocused]);

  const handleSelection = () => {
    if (!allowColor) return;
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0 && editorRef.current?.contains(selection.anchorNode)) {
      try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        setToolbarPos({
          top: rect.top + window.scrollY - 65,
          left: rect.left + rect.width / 2
        });
        setShowToolbar(true);
      } catch (e) {
        setShowToolbar(false);
      }
    } else {
      setShowToolbar(false);
    }
  };

  const applyColor = (color: string) => {
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('foreColor', false, color);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const clearFormat = () => {
    document.execCommand('removeFormat');
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  return (
    <div 
      className="relative group"
      onContextMenu={(e) => e.preventDefault()}
    >
      <input type="color" ref={colorInputRef} className="sr-only" onChange={(e) => applyColor(e.target.value)} />
      
      {showToolbar && allowColor && (
        <div 
          className="fixed z-[999] flex items-center gap-2 p-2 bg-zinc-900 border border-white/10 shadow-2xl rounded-2xl -translate-x-1/2 animate-in fade-in zoom-in duration-200"
          style={{ top: toolbarPos.top, left: toolbarPos.left }}
        >
          <button 
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/10 hover:bg-primary transition-all group"
            onMouseDown={(e) => { e.preventDefault(); colorInputRef.current?.click(); }}
          >
            <Pipette className="w-5 h-5 text-white group-hover:text-black" />
          </button>
          <div className="w-px h-6 bg-white/10 mx-1" />
          <button 
             className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-widest text-white hover:bg-white/10 transition-colors"
             onMouseDown={(e) => { e.preventDefault(); clearFormat(); }}
          >
            Limpar
          </button>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={(e: any) => onChange(e.currentTarget.innerHTML)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => { setIsFocused(false); setShowToolbar(false); }}
        onSelect={handleSelection}
        className={cn(
          "min-h-[80px] p-4 rounded-2xl bg-muted/20 border-2 border-transparent focus:border-primary/30 outline-none text-sm font-bold leading-relaxed transition-all cursor-text",
          className
        )}
      />
      
      {!value && !isFocused && (
        <p className="absolute top-4 left-4 text-muted-foreground opacity-40 pointer-events-none text-xs font-medium italic">
          {placeholder || 'Digite aqui...'}
        </p>
      )}
    </div>
  );
};

const THEME_PRESETS: { id: string; name: string; color: string; secondary: string; layout: LayoutType }[] = [
  { id: 'classico', name: 'Clássico', color: '#f97316', secondary: '', layout: 'grid' },
  { id: 'clinica', name: 'Clínica Azul', color: '#3b82f6', secondary: '', layout: 'grid' },
  { id: 'grafite', name: 'Grafite', color: '#475569', secondary: '', layout: 'grid' },
  { id: 'saude', name: 'Saúde Verde', color: '#10b981', secondary: '#6ee7b7', layout: 'carousel' },
  { id: 'ouro', name: 'Ouro', color: '#D4AF37', secondary: '#f5d77a', layout: 'popup' },
  { id: 'roxo', name: 'Elegante', color: '#7c3aed', secondary: '#c4b5fd', layout: 'mural' },
  { id: 'rose', name: 'Rosé', color: '#e11d48', secondary: '#fda4af', layout: 'grid' },
  { id: 'turquesa', name: 'Turquesa', color: '#0d9488', secondary: '#5eead4', layout: 'mural' },
];

const PlanChip = ({ plan = 'Premium' }: { plan?: string }) => (
  <Link href="/pricing" className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-widest text-primary hover:bg-primary/20">
    <Lock className="w-2.5 h-2.5" /> {plan}
  </Link>
);

type CheckItem = { id: string; label: string; done: boolean; tab: string; hint?: string };

/** Checklist do que falta na página + atalhos para copiar/compartilhar o link. */
const PPChecklist = ({ items, slug, onGo }: { items: CheckItem[]; slug?: string | null; onGo: (tab: string) => void }) => {
  const [open, setOpen] = useState(false);
  const done = items.filter(i => i.done).length;
  const url = slug ? `${SITE_URL}/pp/${slug}` : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast({ title: 'Link copiado!' }); } catch { toast({ variant: 'destructive', title: 'Não foi possível copiar' }); }
  };
  const share = async () => {
    try {
      if ((navigator as any).share) await (navigator as any).share({ title: 'Minha página de avaliações', url });
      else await copy();
    } catch { /* cancelado */ }
  };
  return (
    <div className="border-b bg-background shrink-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 transition-colors">
        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-xs font-black uppercase tracking-widest">Checklist da página <span className="text-primary">{done}/{items.length}</span></p>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} aria-label="Itens concluídos">
            <div className="h-full bg-primary transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
          </div>
        </div>
        <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 animate-in fade-in slide-in-from-top-1">
          <ul className="space-y-1.5">
            {items.map(i => (
              <li key={i.id} className="flex items-center gap-2 text-xs font-medium">
                <span className={cn("h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0", i.done ? "bg-green-500 border-green-500 text-white" : "border-muted-foreground/40")} aria-hidden="true">
                  {i.done && <Check className="w-2.5 h-2.5" />}
                </span>
                <span className={cn("flex-1", i.done && "text-muted-foreground line-through")}>{i.label}{!i.done && i.hint ? <span className="text-muted-foreground"> · {i.hint}</span> : null}</span>
                {!i.done && <button type="button" onClick={() => onGo(i.tab)} className="text-primary font-black underline underline-offset-2">Ir</button>}
              </li>
            ))}
          </ul>
          {url && (
            <div className="flex items-center gap-2 rounded-xl bg-muted/30 p-2">
              <span className="flex-1 min-w-0 truncate text-xs font-mono">{url.replace(/^https?:\/\//, '')}</span>
              <Button type="button" size="sm" variant="outline" onClick={copy} className="h-8 px-2 text-xs font-bold" aria-label="Copiar link da página">Copiar</Button>
              <Button type="button" size="sm" variant="outline" onClick={share} className="h-8 px-2 text-xs font-bold" aria-label="Compartilhar página"><Link2 className="w-3.5 h-3.5" /></Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const PublicPageSettings = ({ 
  themeColor, setThemeColor,
  secondaryColor, setSecondaryColor,
  layout, setLayout,
  logoUrl, setLogoUrl,
  heroTitle, setHeroTitle,
  heroSubtitle, setHeroSubtitle,
  testimonialsTitle, setTestimonialsTitle,
  footerText, setFooterText,
  showLogo, setShowLogo,
  whatsappEnabled, setWhatsappEnabled,
  reviewInviteEnabled, setReviewInviteEnabled,
  whatsappNumber, setWhatsappNumber,
  externalSiteUrl, setExternalSiteUrl,
  externalSiteButtonText, setExternalSiteButtonText,
  customSections, setCustomSections,
  studio, setStudio, googlePlaceId, caps,
  onFileSelect,
  isUploading,
  isGoldPlan,
  isAgency,
  logoInputRef,
  currentSlug, setSlugEdit, activeSlug,
  onClose,
  approvedTestimonials,
  selectedIds,
  toggleSelection,
  SELECTION_LIMIT,
  approvedCount,
  isDirty,
  setSelection
}: Record<string, any> & {
  customSections: CustomSection[];
  setCustomSections: React.Dispatch<React.SetStateAction<CustomSection[]>>;
  studio: StudioData;
  setStudio: React.Dispatch<React.SetStateAction<StudioData>>;
}) => {
  const colors = ['#f97316', '#D4AF37', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#e11d48', '#0d9488', '#7c3aed', '#475569', '#000000', '#ffffff'];
  const router = useRouter();
  const [tab, setTab] = useState('geral');
  const [searchQ, setSearchQ] = useState('');
  const slugChanging = !!currentSlug && currentSlug !== activeSlug;
  const slugError = slugChanging ? validateSlug(currentSlug) : null;
  const tabsScrollRef = useRef<HTMLDivElement>(null);

  const isVideoLogo = useMemo(() => {
    if (!logoUrl) return false;
    const url = logoUrl.toLowerCase();
    return url.includes('.mp4') || url.includes('.webm') || url.includes('.mov');
  }, [logoUrl]);

  return (
    <div className="flex flex-col w-full h-full overflow-hidden bg-background relative">
      <div className="absolute top-4 right-4 z-[100] lg:hidden">
        {onClose && (
          <button 
            onClick={onClose}
            aria-label="Fechar painel"
            className="w-10 h-10 rounded-full bg-background border shadow-lg flex items-center justify-center text-foreground hover:bg-muted active:scale-95 transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-4 border-b bg-muted/10 shrink-0 space-y-1 md:pt-4">
        <h2 className="text-xs font-black uppercase tracking-widest">Configurações</h2>
        <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-tight">Personalize sua página pública</p>
      </div>

      <PPChecklist
        slug={activeSlug}
        onGo={setTab}
        items={[
          { id: 'logo', label: 'Logo ou foto da empresa', done: !!logoUrl, tab: 'geral' },
          { id: 'sel', label: 'Depoimentos selecionados', done: selectedIds.length > 0, tab: 'selecao', hint: 'escolha ao menos 1' },
          { id: 'nota', label: 'Nota média visível', done: (approvedCount ?? 0) >= MIN_PROOVA_RATINGS, tab: 'selecao', hint: `${approvedCount ?? 0}/${MIN_PROOVA_RATINGS} avaliações aprovadas` },
          ...(isGoldPlan ? [{ id: 'titulo', label: 'Título personalizado', done: !!String(heroTitle || '').replace(/<[^>]*>/g, '').trim(), tab: 'conteudo' }] : []),
          ...(caps.whatsappButton ? [{ id: 'wa', label: 'WhatsApp ligado e com número', done: !!whatsappEnabled && !!normalizeBrWhatsapp(whatsappNumber), tab: 'social' }] : []),
          { id: 'salvo', label: 'Alterações salvas', done: !isDirty, tab: 'geral', hint: 'clique em Salvar' },
        ]}
      />

      <Tabs value={tab} onValueChange={setTab} className="w-full flex-1 flex flex-col min-h-0">
        <div className="w-full border-b bg-background/50 backdrop-blur-sm sticky top-0 z-20 overflow-hidden relative group/tabs">
          <div className="absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none opacity-0 group-hover/tabs:opacity-100 transition-opacity" />
          <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none opacity-0 group-hover/tabs:opacity-100 transition-opacity" />
          
          <div 
            ref={tabsScrollRef}
            className="w-full overflow-x-auto scrollbar-hide flex items-center px-0.5"
          >
            <TabsList className="flex w-max justify-start rounded-none bg-transparent h-12 shrink-0 gap-0.5">
              {[
                { id: 'geral', label: 'Visual', icon: Palette },
                { id: 'selecao', label: 'Depoimentos', icon: ListChecks, badge: selectedIds.length },
                { id: 'conteudo', label: 'Textos', icon: Type, locked: !(isGoldPlan || caps.customSections > 0) },
                { id: 'blocos', label: 'Blocos', icon: Layout },
                { id: 'social', label: 'Divulgação', icon: Link2 },
              ].map((tab) => (
                <TabsTrigger 
                  key={tab.id}
                  value={tab.id} 
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1.5 px-3 h-full rounded-none border-b-2 border-transparent transition-all min-w-[68px] sm:min-w-[78px]",
                    "data-[state=active]:border-primary data-[state=active]:text-primary",
                    "hover:text-primary/70"
                  )}
                >
                  <div className="relative">
                    <tab.icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    {tab.badge !== undefined && tab.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2 bg-primary text-white text-[11px] font-black w-3.5 h-3.5 flex items-center justify-center rounded-full ring-2 ring-background shadow-sm">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[10px] font-black uppercase tracking-tight flex items-center gap-0.5 whitespace-nowrap">
                    {tab.label}
                    {tab.locked && <Lock className="w-2 h-2 opacity-50" />}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </div>
        
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-5 pb-6">
             <TabsContent value="geral" className="mt-0 space-y-5 outline-none">
                <section className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Identidade de Marca (Logo/GIF/Vídeo)</Label>
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-20 h-20 rounded-3xl border-2 border-dashed border-primary/20 flex items-center justify-center bg-primary/5 overflow-hidden group cursor-pointer relative shadow-inner",
                      isUploading && "opacity-50"
                    )} onClick={() => logoInputRef.current?.click()}>
                      {logoUrl ? (
                        isVideoLogo ? (
                          <video src={logoUrl} className="w-full h-full object-cover" autoPlay loop muted playsInline />
                        ) : (
                          <img src={logoUrl} alt="Logo" className="w-full h-full object-cover" />
                        )
                      ) : (
                        isUploading ? <Loader2 className="animate-spin text-primary" /> : <Upload className="w-6 h-6 text-primary" />
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                         <Palette className="w-4 h-4 text-white" />
                      </div>
                      <input type="file" ref={logoInputRef} className="hidden" accept="image/*,video/*" onChange={(e) => onFileSelect(e, 'logo')} />
                    </div>
                    <div className="flex-1 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-tight">Mídia de Identidade</p>
                      <p className="text-[11px] text-muted-foreground leading-tight font-medium">Aceitamos Imagem, GIF ou Vídeo curto.</p>
                      {logoUrl && <button onClick={() => setLogoUrl('')} className="text-[10px] font-black uppercase text-destructive hover:underline pt-1 transition-all">Remover</button>}
                    </div>
                  </div>
                </section>

                <section className="space-y-3">
                   <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Temas prontos</Label>
                   <div className="grid grid-cols-2 gap-2.5">
                     {THEME_PRESETS.map(t => {
                       const active = themeColor === t.color && (secondaryColor || '') === (caps.secondaryColor ? t.secondary : '');
                       return (
                         <button
                           key={t.id}
                           onClick={() => {
                             setThemeColor(t.color);
                             setSecondaryColor(caps.secondaryColor ? t.secondary : '');
                             if (caps.layouts.includes(t.layout)) setLayout(t.layout);
                             if (!caps.secondaryColor || !caps.layouts.includes(t.layout)) {
                               toast({ title: `Tema ${t.name} aplicado`, description: 'Alguns detalhes (brilho e layout) são do plano Premium.' });
                             }
                           }}
                           className={cn(
                             "flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all hover:border-primary/30",
                             active ? "border-primary bg-primary/5" : "border-transparent bg-muted/20"
                           )}
                         >
                           <span className="flex shrink-0">
                             <span className="h-6 w-6 rounded-full border-2 border-background shadow" style={{ backgroundColor: t.color }} />
                             <span className="-ml-2 h-6 w-6 rounded-full border-2 border-background shadow" style={{ backgroundColor: t.secondary || t.color, opacity: t.secondary ? 1 : 0.4 }} />
                           </span>
                           <span className="text-[10px] font-black uppercase tracking-tight leading-tight">{t.name}</span>
                         </button>
                       );
                     })}
                   </div>
                   <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">Aplica cores e layout. Seus textos não mudam, e dá para ajustar tudo depois.</p>
                </section>

                <section className="space-y-3">
                   <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Cor Principal (Marca)</Label>
                   <div className="flex flex-wrap gap-2.5">
                     {colors.map(c => (
                       <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={themeColor === c} onClick={() => setThemeColor(c)} className={cn("w-8 h-8 rounded-full border-2 transition-all hover:scale-110 shadow-sm", themeColor === c ? "border-primary scale-110 ring-4 ring-primary/10" : "border-transparent")} style={{ backgroundColor: c }} />
                     ))}
                     <div className="relative group">
                       <input type="color" aria-label="Escolher outra cor principal" value={themeColor} onChange={(e) => setThemeColor(e.target.value)} className="w-8 h-8 rounded-full border-2 border-transparent cursor-pointer overflow-hidden p-0 opacity-0 absolute inset-0 z-10" />
                       <div className="w-8 h-8 rounded-full border-2 border-dashed border-primary/40 flex items-center justify-center bg-muted/20 group-hover:bg-primary/10 transition-colors"><Plus className="w-4 h-4 text-primary" /></div>
                     </div>
                   </div>
                </section>

                <section className="space-y-3">
                   <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Layout dos Depoimentos</Label>
                   <div className="grid grid-cols-2 gap-3.5">
                     {[
                       { id: 'grid', label: 'Grade', icon: LayoutGridIcon, desc: 'Clássico e sólido' },
                       { id: 'mural', label: 'Mural', icon: Layout, desc: 'Dinâmico Pinterest' },
                       { id: 'carousel', label: 'Carrossel', icon: Play, desc: 'Foco um a um' },
                       { id: 'popup', label: 'Destaque', icon: MessageCircle, desc: 'O melhor por vez' },
                     ].map(l => (
                       <button 
                         key={l.id} 
                         onClick={() => caps.layouts.includes(l.id) && setLayout(l.id as LayoutType)}
                         disabled={!caps.layouts.includes(l.id)}
                         className={cn(
                           "flex flex-col items-center justify-center p-4 rounded-[1.5rem] border-2 transition-all gap-2 text-center shadow-sm relative",
                           !caps.layouts.includes(l.id) && "opacity-50 cursor-not-allowed",
                           layout === l.id ? "bg-primary/5 border-primary shadow-inner" : "bg-muted/20 border-transparent hover:border-primary/20"
                         )}
                       >
                         {!caps.layouts.includes(l.id) && <span className="absolute top-2 right-2"><PlanChip /></span>}
                         <l.icon className={cn("w-6 h-6", layout === l.id ? "text-primary" : "text-muted-foreground")} />
                         <div className="space-y-0.5">
                            <p className="text-[10px] font-black uppercase tracking-tight">{l.label}</p>
                            <p className="text-[10px] opacity-60 font-medium leading-none uppercase">{l.desc}</p>
                         </div>
                       </button>
                     ))}
                   </div>
                </section>
                
                <section className="space-y-3">
                  <div className="flex items-center justify-between p-4 rounded-[1.5rem] bg-muted/20 border border-muted">
                    <div className="space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-tight flex items-center gap-2">Cor Secundária (Efeitos) {!caps.secondaryColor && <PlanChip />}</p>
                      <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-tight">Ativa brilho e bordas na cor secundária</p>
                    </div>
                    <div className="relative">
                       <input type="color" aria-label="Cor secundária" disabled={!caps.secondaryColor} value={secondaryColor || '#ffffff'} onChange={(e) => setSecondaryColor(e.target.value)} className="w-8 h-8 rounded-full border-2 border-transparent cursor-pointer shadow-md" />
                    </div>
                  </div>
                  {secondaryColor && <button onClick={() => setSecondaryColor('')} className="text-[10px] font-black uppercase text-destructive hover:underline ml-1 transition-all">Desativar Efeitos</button>}
                </section>
             </TabsContent>

             <TabsContent value="selecao" className="mt-0 space-y-4 outline-none">
                <div className="flex items-center justify-between bg-primary/5 p-4 rounded-2xl border border-primary/10">
                  <div className="space-y-0.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-primary">Seu Acervo</Label>
                    <p className="text-[11px] text-muted-foreground font-medium">Toque para exibir na página</p>
                  </div>
                  <Badge variant="secondary" className="font-black h-6 text-[11px] bg-primary text-white border-none px-2">
                    {selectedIds.length} / {SELECTION_LIMIT === Infinity ? '∞' : SELECTION_LIMIT}
                  </Badge>
                </div>

                {(approvedTestimonials?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <Input aria-label="Buscar depoimento" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Buscar por nome ou texto" className="h-9 rounded-xl text-xs" />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl text-[11px] font-bold gap-1.5" onClick={() => {
                        const ms = (t: any) => t.createdAt?.toMillis?.() ?? 0;
                        const best = [...approvedTestimonials].filter((t: any) => (t.rating || 5) >= 4)
                          .sort((a: any, b: any) => ((b.rating || 5) - (a.rating || 5)) || (ms(b) - ms(a)))
                          .slice(0, Math.min(SELECTION_LIMIT, 12)).map((t: any) => t.id);
                        if (!best.length) { toast({ title: 'Nenhum depoimento de 4 ou 5 estrelas ainda' }); return; }
                        if (selectedIds.length && !window.confirm('Substituir a seleção atual pelos melhores depoimentos?')) return;
                        setSelection(best);
                      }}><Sparkles className="w-3.5 h-3.5" /> Selecionar os melhores</Button>
                      <Button type="button" variant="ghost" size="sm" className="h-9 rounded-xl text-[11px] font-bold" disabled={!selectedIds.length} onClick={() => setSelection([])}>Limpar</Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5" role="group" aria-label="Depoimentos aprovados">
                  {approvedTestimonials?.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground bg-muted/10 rounded-2xl border-2 border-dashed border-primary/10">
                      <MessageSquare className="w-8 h-8 mx-auto mb-3 opacity-40" />
                      <p className="text-[10px] font-black uppercase tracking-widest">Nenhum depoimento aprovado</p>
                    </div>
                  ) : [...(approvedTestimonials || [])]
                    .sort((a: any, b: any) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
                    .filter((t: any) => !searchQ.trim() || `${t.userName} ${t.text}`.toLowerCase().includes(searchQ.trim().toLowerCase()))
                    .map((t: any) => {
                    const isSelected = selectedIds.includes(t.id);
                    const date = t.createdAt?.toDate ? t.createdAt.toDate().toLocaleDateString('pt-BR') : '';
                    return (
                      <div
                        key={t.id}
                        role="checkbox"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={() => toggleSelection(t.id)}
                        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleSelection(t.id); } }}
                        className={cn(
                          "p-4 rounded-2xl border-2 transition-all cursor-pointer flex gap-3 items-start relative group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          isSelected ? "bg-primary/5 border-primary shadow-sm" : "bg-muted/10 border-transparent hover:border-primary/20"
                        )}
                      >
                        <div className={cn(
                          "h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all shadow-sm",
                          isSelected ? "bg-primary border-primary" : "border-muted-foreground/30 bg-background"
                        )} aria-hidden="true">
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-black text-[10px] uppercase truncate tracking-tight">{t.userName}</p>
                            {date && <span className="text-[11px] text-muted-foreground shrink-0">{date}</span>}
                          </div>
                          <div className="flex gap-0.5" role="img" aria-label={`${t.rating || 5} de 5 estrelas`}>
                            {[1, 2, 3, 4, 5].map(n => <Star key={n} className={cn("w-3.5 h-3.5 text-amber-400", n <= (t.rating || 5) ? "fill-current" : "opacity-20")} aria-hidden="true" />)}
                          </div>
                          {t.text && t.text !== '(Depoimento em Vídeo)' && <p className="text-[11px] text-muted-foreground leading-relaxed italic line-clamp-3 font-medium">"{t.text}"</p>}
                          {t.videoUrl && <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-black uppercase border-primary/30 text-primary">Vídeo</Badge>}
                        </div>
                      </div>
                    );
                  })}
                </div>
             </TabsContent>

             <TabsContent value="conteudo" className="mt-0 space-y-5 outline-none">
               {!(isGoldPlan || caps.customSections > 0) ? (
                 <div className="p-8 text-center bg-primary/5 rounded-[2.5rem] border-2 border-dashed border-primary/20 space-y-4">
                   <div className="mx-auto w-14 h-14 bg-primary/10 rounded-[1.5rem] flex items-center justify-center text-primary shadow-inner"><Gem className="w-7 h-7" /></div>
                   <div className="space-y-2">
                     <h4 className="text-xs font-black uppercase tracking-tight">Textos personalizados</h4>
                     <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">Assine um plano Proova AI para liberar edição rica de texto, cores personalizadas e seções ilimitadas.</p>
                   </div>
                   <Button onClick={() => router.push('/pricing')} className="w-full h-10 rounded-xl font-black uppercase tracking-widest text-[10px] bg-primary shadow-lg hover:bg-primary/90">Ver planos</Button>
                 </div>
               ) : (
                 <div className="space-y-4">
                    <section className="space-y-2.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Título de Impacto (Herói)</Label>
                      <RichTextEditor value={heroTitle} onChange={setHeroTitle} allowColor={isGoldPlan} placeholder="Ex: O que dizem sobre nossa marca" />
                    </section>
                    <section className="space-y-2.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Subtítulo de Apoio</Label>
                      <RichTextEditor value={heroSubtitle} onChange={setHeroSubtitle} allowColor={isGoldPlan} placeholder="Ex: Milhares de clientes satisfeitos pelo Brasil" />
                    </section>
                    <section className="space-y-2.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Título da Seção de Depoimentos</Label>
                      <Input aria-label="Título da seção de depoimentos" value={testimonialsTitle} onChange={(e) => setTestimonialsTitle(e.target.value)} placeholder="Ex: Relatos Reais" className="h-10 rounded-xl bg-muted/20 border-transparent focus:ring-primary/20 text-[11px] font-bold" />
                    </section>

                    <section className="space-y-3 pt-4">
                       <div className="flex items-center justify-between">
                          <h4 className="text-[10px] font-black uppercase tracking-widest opacity-60">Seções Customizadas</h4>
                          <Button 
                            size="sm" 
                            variant="outline" 
                            disabled={customSections.length >= caps.customSections}
                            onClick={() => setCustomSections([...customSections, { id: Date.now().toString(), title: 'Nova Seção', subtitle: '', content: 'Conteúdo da seção...', buttonText: '', buttonUrl: '', variant: 'light' }])}
                            className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5 border-primary/20 text-primary hover:bg-primary/5"
                          >
                            <Plus className="w-3.5 h-3.5" /> Adicionar
                          </Button>
                       </div>
                       
                       <Accordion type="single" collapsible className="space-y-2">
                         {customSections.map((section, index) => (
                           <AccordionItem key={section.id} value={section.id} className="border bg-muted/10 rounded-2xl px-4 overflow-hidden shadow-sm">
                             <AccordionTrigger className="hover:no-underline text-[10px] font-black uppercase tracking-tight py-3">
                               Seção {index + 1}: {section.title.replace(/<[^>]*>?/gm, '').substring(0, 15)}...
                             </AccordionTrigger>
                             <AccordionContent className="space-y-3 pb-6">
                                <div className="space-y-2">
                                   <Label className="text-[10px] font-black uppercase">Título</Label>
                                   <Input aria-label="Título da seção" value={section.title} onChange={(e) => {
                                      const newSections = [...customSections];
                                      newSections[index] = { ...section, title: e.target.value };
                                      setCustomSections(newSections);
                                   }} className="h-9 rounded-xl" />
                                </div>
                                <div className="space-y-2">
                                   <Label className="text-[10px] font-black uppercase">Subtítulo</Label>
                                   <RichTextEditor value={section.subtitle} onChange={(val) => {
                                      const newSections = [...customSections];
                                      newSections[index] = { ...section, subtitle: val };
                                      setCustomSections(newSections);
                                   }} allowColor={isGoldPlan} placeholder="Subtítulo opcional" />
                                </div>
                                <div className="space-y-2">
                                   <Label className="text-[10px] font-black uppercase">Texto</Label>
                                   <Textarea value={section.content} onChange={(e) => {
                                      const newSections = [...customSections];
                                      newSections[index] = { ...section, content: e.target.value };
                                      setCustomSections(newSections);
                                   }} className="rounded-xl min-h-[100px] text-[11px]" />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                   <div className="space-y-2">
                                      <Label className="text-[10px] font-black uppercase">Botão</Label>
                                      <Input aria-label="Texto do botão da seção" value={section.buttonText} onChange={(e) => {
                                         const newSections = [...customSections];
                                         newSections[index] = { ...section, buttonText: e.target.value };
                                         setCustomSections(newSections);
                                      }} placeholder="Opcional" className="h-9 rounded-xl text-[11px]" />
                                   </div>
                                   <div className="space-y-2">
                                      <Label className="text-[10px] font-black uppercase">URL</Label>
                                      <Input aria-label="Endereço do botão da seção" value={section.buttonUrl} onChange={(e) => {
                                         const newSections = [...customSections];
                                         newSections[index] = { ...section, buttonUrl: e.target.value };
                                         setCustomSections(newSections);
                                      }} placeholder="https://..." className="h-9 rounded-xl text-[11px]" />
                                   </div>
                                </div>
                                <div className="space-y-2">
                                   <Label className="text-[10px] font-black uppercase">Estilo</Label>
                                   <Select value={section.variant} onValueChange={(val: any) => {
                                      const newSections = [...customSections];
                                      newSections[index] = { ...section, variant: val };
                                      setCustomSections(newSections);
                                   }}>
                                      <SelectTrigger className="h-9 rounded-xl text-[11px] font-bold">
                                         <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-xl">
                                         <SelectItem value="light">Claro</SelectItem>
                                         <SelectItem value="dark">Escuro</SelectItem>
                                         <SelectItem value="accent">Marca</SelectItem>
                                      </SelectContent>
                                   </Select>
                                </div>
                                <button 
                                  aria-label="Remover seção"
                                  onClick={() => setCustomSections(customSections.filter((_, i) => i !== index))}
                                  className="w-full h-9 rounded-xl text-destructive hover:bg-destructive/10 text-[10px] font-black uppercase gap-2 border border-transparent transition-colors mt-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5 mx-auto" />
                                </button>
                             </AccordionContent>
                           </AccordionItem>
                         ))}
                       </Accordion>
                    </section>
                 </div>
               )}
             </TabsContent>

             <TabsContent value="blocos" className="mt-0 space-y-5 outline-none">
               <StudioPanel studio={studio} setStudio={setStudio} googlePlaceId={googlePlaceId} caps={caps} />
             </TabsContent>

             <TabsContent value="social" className="mt-0 space-y-5 outline-none">
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Link da Página</Label>
                    {!isGoldPlan && <Lock className="w-3 h-3 text-muted-foreground opacity-40" />}
                  </div>
                  <div className={cn(
                    "flex items-center gap-1 bg-muted/20 rounded-xl px-4 border border-transparent focus-within:ring-2 focus-within:ring-primary/20 transition-all",
                    !isGoldPlan && "opacity-60 cursor-not-allowed bg-muted/40"
                  )}>
                    <span className="text-[10px] font-black opacity-40 uppercase tracking-tighter">/pp/</span>
                    <input 
                      disabled={!isGoldPlan}
                      value={currentSlug} 
                      onChange={(e) => setSlugEdit(normalizeSlugInput(e.target.value))} maxLength={40} aria-label="Link da página" aria-invalid={!!slugError} 
                      className="h-10 flex-1 bg-transparent border-none focus:ring-0 text-[11px] font-mono font-bold" 
                    />
                  </div>
                  {slugError && <p className="text-[11px] font-bold text-destructive px-1" role="alert">{slugError}</p>}
                  {slugChanging && !slugError && (
                    <p className="text-[11px] font-medium text-muted-foreground leading-relaxed px-1 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
                      Este link também é o da sua página de coleta (<span className="font-mono">/c/{currentSlug}</span>). O link antigo continua funcionando e redireciona para o novo, inclusive QR Codes e links já enviados. Mesmo assim, atualize o que estiver impresso quando puder.
                    </p>
                  )}
                </section>

                <section className="space-y-3">
                   <div className="flex items-center justify-between p-4 rounded-[1.5rem] bg-green-500/5 border border-green-500/20 shadow-sm">
                      <div className="flex items-center gap-3">
                         <div className="p-2.5 rounded-xl bg-green-500/10 text-green-600"><MessageCircle className="w-5 h-5" /></div>
                         <p className="text-[10px] font-black uppercase tracking-tight flex items-center gap-2">Botão WhatsApp {!caps.whatsappButton && <PlanChip />}</p>
                      </div>
                      <Switch aria-label="Botão de WhatsApp" checked={whatsappEnabled && caps.whatsappButton} disabled={!caps.whatsappButton} onCheckedChange={setWhatsappEnabled} />
                   </div>
                   {whatsappEnabled && (
                     <div className="space-y-3 p-4 rounded-[2rem] border-2 border-dashed border-green-500/30 bg-green-500/5 animate-in fade-in slide-in-from-top-3">
                        <div className="space-y-2.5">
                           <Label className="text-[10px] font-black uppercase ml-1 opacity-60">Seu WhatsApp (com DDD)</Label>
                           <WhatsappInput aria-label="WhatsApp com DDD" value={whatsappNumber} onValueChange={setWhatsappNumber} className="h-10 rounded-xl bg-background border-green-500/20 focus:ring-green-500/20 font-bold" />
                        </div>
                     </div>
                   )}
                </section>

                <section className="space-y-2">
                   <div className="flex items-center justify-between p-4 rounded-[1.5rem] bg-primary/5 border border-primary/20 shadow-sm">
                      <div className="flex items-center gap-3">
                         <div className="p-2.5 rounded-xl bg-primary/10 text-primary"><Star className="w-5 h-5" /></div>
                         <div>
                            <p className="text-[10px] font-black uppercase tracking-tight">Convite para avaliar</p>
                            <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Bloco "Já foi atendido?" no fim da página, com o botão para o cliente deixar a avaliação.</p>
                         </div>
                      </div>
                      <Switch aria-label="Convite para avaliar" checked={reviewInviteEnabled} onCheckedChange={setReviewInviteEnabled} />
                   </div>
                </section>

                <section className="space-y-3">
                   <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center gap-2">Site Oficial (Botão Rodapé) {!caps.externalSite && <PlanChip />}</Label>
                   <div className="space-y-3">
                      <Input aria-label="Texto do botão do site" disabled={!caps.externalSite} value={externalSiteButtonText} onChange={(e) => setExternalSiteButtonText(e.target.value)} placeholder="Texto do botão" className="h-9 rounded-xl" />
                      <Input aria-label="Endereço do site oficial" disabled={!caps.externalSite} value={externalSiteUrl} onChange={(e) => setExternalSiteUrl(e.target.value)} placeholder="https://www.seusite.com.br" className="h-9 rounded-xl" />
                   </div>
                </section>

                <section className="space-y-4">
                   <Label className="text-[10px] font-black uppercase tracking-widest opacity-60">Configurações de Rodapé</Label>
                   <div className="space-y-3">
                      <Input aria-label="Texto de direitos do rodapé" value={footerText} onChange={(e) => setFooterText(e.target.value)} placeholder="Copyright" className="h-9 rounded-xl" />
                      <div className="flex items-center justify-between p-4 rounded-[1.5rem] bg-muted/10 border border-muted">
                        <p className="text-[10px] font-black uppercase tracking-tight flex items-center gap-2">Exibir Powered by Proova AI {!caps.removeBranding && <PlanChip plan="PRO" />}</p>
                        <Switch aria-label="Exibir Powered by Proova AI" checked={showLogo || !caps.removeBranding} disabled={!caps.removeBranding} onCheckedChange={setShowLogo} />
                      </div>
                   </div>
                </section>
             </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
    </div>
  );
};

/**
 * Fecha o painel lateral esquerdo arrastando para a esquerda (celular).
 * Ignora gestos que começam em campos, sliders ou áreas com rolagem horizontal.
 */
function useSwipeClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  const st = useRef<{ x: number; y: number; lock: 'h' | 'v' | null; dx: number } | null>(null);

  const blocked = (el: EventTarget | null) => {
    let n = el as HTMLElement | null;
    while (n && n !== ref.current) {
      if (n.matches?.('input, textarea, select, [role="slider"], [data-no-swipe]')) return true;
      if (n.scrollWidth > n.clientWidth + 2) {
        const ox = getComputedStyle(n).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      n = n.parentElement;
    }
    return false;
  };

  return {
    ref,
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1 || blocked(e.target)) { st.current = null; return; }
      st.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, lock: null, dx: 0 };
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = st.current; const el = ref.current;
      if (!s || !el) return;
      const dx = e.touches[0].clientX - s.x;
      const dy = e.touches[0].clientY - s.y;
      if (!s.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        s.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
      }
      if (s.lock !== 'h') return;
      s.dx = Math.min(0, dx);
      el.style.transition = 'none';
      el.style.transform = `translateX(${s.dx}px)`;
    },
    onTouchEnd: () => {
      const s = st.current; const el = ref.current;
      st.current = null;
      if (!s || !el || s.lock !== 'h') return;
      el.style.transition = '';
      if (s.dx < -70) {
        onClose();
        setTimeout(() => { if (ref.current) ref.current.style.transform = ''; }, 400);
      } else {
        el.style.transform = '';
      }
    },
    onTouchCancel: () => {
      st.current = null;
      if (ref.current) { ref.current.style.transition = ''; ref.current.style.transform = ''; }
    },
  };
}

export default function PPEditorPage() {
  const { user, loading: authLoading } = useUser();
  const db = useFirestore();
  const auth = useAuth();
  const storage = useStorage();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const userDocRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  // Empresa ativa: a página pública é dela. userData = perfil da pessoa (plano) + empresa.
  const { userData: person, business, businessId, loading: userDataLoading, hasNoBusiness } = useActiveBusiness();
  const userData = useMemo(() => (person ? { ...person, ...(business || {}) } : person), [person, business]);
  const vocab = vocabFor((userData as any)?.businessType);
  useEffect(() => { if (hasNoBusiness) router.replace('/settings?aba=empresa'); }, [hasNoBusiness, router]);
  const tour = usePageTour(userDocRef, userData, 'editorTourDone');
  const swipe = useSwipeClose(() => setIsSheetOpen(false));
  const tourSteps: TourStep[] = useMemo(() => {
    const desktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    return [
      { title: 'Seu Studio da página pública ✨', text: 'Aqui você monta o seu Link in Bio. Tudo o que mudar aparece na hora no celular ao lado. Vamos ver o essencial em 1 minuto.' },
      desktop
        ? { target: 'e-panel', title: 'Painel de edição', text: 'Cores, seleção de depoimentos, textos, blocos (Sobre, Horários, Perguntas, Mapa), layout e contato. Use as abas no topo do painel.' }
        : { target: 'e-panel-btn', title: 'Menu de edição', text: 'Toque aqui para abrir cores, depoimentos, textos, blocos, layout e contato. As abas ficam no topo do menu. Para fechar, é só arrastar o menu para a esquerda (deslizar).' },
      ...(desktop ? [] : [{ title: 'Fechar deslizando 👈', text: 'No celular, para fechar o menu de edição basta arrastar/deslizar o painel para a esquerda. Você também pode tocar no X.' }]),
      { target: 'e-preview', title: 'Pré-visualização ao vivo', text: `É assim que seus ${vocab.clientes} verão a página no celular. Ela muda conforme você edita.` },
      { target: 'e-view', title: 'Visualizar', text: 'Abre a página pública real, do jeito que está salva.' },
      { target: 'e-save', title: 'Salvar', text: 'As mudanças só vão para o ar quando você salvar. Alguns recursos dependem do seu plano e aparecem com cadeado.' },
    ] as TourStep[];
  }, [vocab]);

  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const ppRef = useMemo(() => {
    if (!db || !businessId || !activeSlug) return null;
    return doc(db, 'businesses', businessId, 'pp', 'main');
  }, [db, businessId, activeSlug]);
  const { data: ppData } = useDoc(ppRef);

  const isAgency = useMemo(() => {
    return userData?.businessType === 'agencia';
  }, [userData]);

  const isEnterprise = userData?.membershipStatus === 'enterprise' || userData?.membershipStatus === 'pilot';
  const isGoldPlan = isEnterprise || userData?.membershipStatus === 'gold' || userData?.membershipStatus === 'trial';
  const caps = useMemo(() => ppCaps(ppPlanOf(userData?.membershipStatus)), [userData?.membershipStatus]);
  const SELECTION_LIMIT = caps.selectionLimit;

  const testimonialsQuery = useMemo(() => {
    if (!db || !user || !businessId) return null;
    return query(collection(db, 'businesses', businessId, 'testimonials'), where('status', '==', 'approved'));
  }, [db, user, businessId]);

  const { data: approvedTestimonials, loading: testimonialsLoading } = useCollection(testimonialsQuery);

  const [rawSelectedIds, setSelectedIds] = useState<string[]>([]);
  // Só conta o que ainda existe e está aprovado (depoimento excluído/reprovado não ocupa vaga nem aparece no contador).
  const selectedIds = useMemo(() => {
    if (!approvedTestimonials) return rawSelectedIds;
    const alive = new Set(approvedTestimonials.map((t: any) => t.id));
    return rawSelectedIds.filter(id => alive.has(id));
  }, [rawSelectedIds, approvedTestimonials]);
  const [themeColor, setThemeColor] = useState('#f97316');
  const [secondaryColor, setSecondaryColor] = useState('');
  const [layout, setLayout] = useState<LayoutType>('grid'); 
  const [logoUrl, setLogoUrl] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [testimonialsTitle, setTestimonialsTitle] = useState('');
  const [footerText, setFooterText] = useState('');
  const [showLogo, setShowLogo] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [reviewInviteEnabled, setReviewInviteEnabled] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [externalSiteUrl, setExternalSiteUrl] = useState('');
  const [externalSiteButtonText, setExternalSiteButtonText] = useState('');
  const [customSections, setCustomSections] = useState<CustomSection[]>([]);
  const [studio, setStudio] = useState<StudioData>(defaultStudio());
  const [slugEdit, setSlugEdit] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  
  const toggleButtonRef = useRef<HTMLButtonElement>(null);

  const [tempImage, setTempImage] = useState<string | null>(null);
  const [cropType, setCropType] = useState<'logo' | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  // Mídias enviadas nesta sessão: as que não forem a final são apagadas do Storage ao salvar.
  const uploadedMedia = useRef<string[]>([]);

  useEffect(() => {
    if (userData?.companySlug) {
      setActiveSlug(userData.companySlug);
      setSlugEdit(userData.companySlug);
    }
  }, [userData?.companySlug]);

  // O formulário é preenchido UMA vez por página (link). Atualizações seguintes do Firestore (inclusive as do
  // próprio salvamento) não sobrescrevem o que a pessoa está digitando.
  const hydratedSlug = useRef<string | null>(null);
  useEffect(() => {
    if (!ppData || !activeSlug || hydratedSlug.current === activeSlug) return;
    hydratedSlug.current = activeSlug;
    setHydrated(true);
    setSelectedIds(ppData.selectedTestimonialIds || []);
    setThemeColor(ppData.themeColor || '#f97316');
    setSecondaryColor(ppData.secondaryColor || '');
    setLayout(ppData.layout || 'grid');
    setLogoUrl(ppData.logoUrl || '');
    setHeroTitle(ppData.heroTitle || '');
    setHeroSubtitle(ppData.heroSubtitle || '');
    setTestimonialsTitle(ppData.testimonialsTitle || '');
    setFooterText(ppData.footerText || '');
    setShowLogo(ppData.showLogo !== undefined ? ppData.showLogo : true);
    setWhatsappEnabled(ppData.whatsappEnabled || false);
    setReviewInviteEnabled(ppData.reviewInviteEnabled !== false);
    setWhatsappNumber(formatBrWhatsapp(ppData.whatsappNumber || ''));
    setExternalSiteUrl(ppData.externalSiteUrl || '');
    setExternalSiteButtonText(ppData.externalSiteButtonText || '');
    setCustomSections(ppData.customSections || []);
    setStudio(normalizeStudio(ppData.studio));
    // O WhatsApp da conta (configurações/dash) é a fonte principal: aparece já preenchido.
    const cw = userData?.contactWhatsapp;
    if (cw) {
      setWhatsappNumber(formatBrWhatsapp(String(cw)));
      if (ppData.whatsappEnabled === undefined) setWhatsappEnabled(true);
    }
  }, [ppData, activeSlug, userData?.contactWhatsapp]);

  // Conta sem página salva ainda: preenche o WhatsApp da conta uma única vez.
  const whatsappSeeded = useRef(false);
  useEffect(() => {
    const cw = userData?.contactWhatsapp;
    if (whatsappSeeded.current || !cw) return;
    whatsappSeeded.current = true;
    setWhatsappNumber(formatBrWhatsapp(String(cw)));
  }, [userData?.contactWhatsapp]);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [user, authLoading, router]);

  const handleSave = async () => {
    if (!user || !db || !userData || !businessId) return;
    setIsSaving(true);
    const savedJson = formJson;
    const oldSlug = userData.companySlug;
    const newSlug = normalizeSlugInput(slugEdit.trim());
    const isSlugChanging = newSlug !== oldSlug && newSlug !== '';

    try {
      // 1) Valida e limpa tudo ANTES de qualquer gravação (limites do plano, HTML, endereços).
      const waNormalized = normalizeBrWhatsapp(whatsappNumber);
      if (whatsappNumber.trim() && !waNormalized) throw new Error(`WhatsApp inválido. Use DDD + número, ex.: ${WHATSAPP_EXAMPLE}.`);
      const clean = buildPPPayload(
        { selectedIds, heroTitle, heroSubtitle, testimonialsTitle, footerText, externalSiteUrl, externalSiteButtonText, customSections: customSections || [] },
        caps,
        new Set((approvedTestimonials || []).map((t: any) => t.id)),
      );
      if (slugEdit.trim() && isSlugChanging) {
        const invalid = validateSlug(newSlug);
        if (invalid) throw new Error(invalid);
      }

      // 2) Troca de link: atômica, com redirecionamento do link antigo e a página acompanhando o novo.
      if (isSlugChanging) await changeCompanySlug(db, user.uid, businessId!, oldSlug, newSlug);

      // 3) Grava.
      const batch = writeBatch(db);
      if (waNormalized) batch.update(doc(db, 'businesses', businessId!), { contactWhatsapp: waNormalized });
      const targetPPRef = doc(db, 'businesses', businessId!, 'pp', 'main');
      batch.set(targetPPRef, {
        ...clean,
        themeColor, secondaryColor, layout, logoUrl, showLogo,
        whatsappEnabled, reviewInviteEnabled, whatsappNumber: waNormalized || '',
        studio,
        updatedAt: serverTimestamp()
      }, { merge: true });
      await batch.commit();
      if (isSlugChanging) { hydratedSlug.current = newSlug; setActiveSlug(newSlug); } // o formulário já tem o que foi salvo

      // 4) Apaga do Storage as mídias que ficaram sem uso (logo anterior e uploads descartados).
      const stale = Array.from(new Set([ppData?.logoUrl, ...uploadedMedia.current].filter((u): u is string => !!u && u !== logoUrl && isOwnPPMedia(u, user.uid, businessId!))));
      uploadedMedia.current = [];
      if (storage) await Promise.all(stale.map(u => deleteObject(ref(storage, u)).catch(() => {})));
      setBaseline(savedJson);
      toast({ title: "Configuração Salva!" });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Erro ao salvar", description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const onFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, type: 'logo') => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo depois de um erro
    if (!file) return;

    const check = validateLogoFile(file);
    if (!check.ok) { toast({ variant: 'destructive', title: 'Arquivo não aceito', description: check.error }); return; }
    const isVideo = check.kind === 'video';
    const isGif = check.kind === 'gif';

    if (isVideo && (await readVideoDuration(file) ?? 0) > LOGO_MAX_VIDEO_SECONDS) {
      toast({ variant: 'destructive', title: 'Vídeo muito longo', description: `Use um vídeo de até ${LOGO_MAX_VIDEO_SECONDS} segundos.` });
      return;
    }

    if (isVideo || isGif) {
      if (!user || !storage || !activeSlug) return;
      setIsUploading(true);
      try {
        const storageRef = ref(storage, `users/${user.uid}/b/${businessId}/pp/${type}_${Date.now()}.${check.ext}`);
        await uploadBytes(storageRef, file, { contentType: file.type });
        const url = await getDownloadURL(storageRef);
        uploadedMedia.current.push(url);
        setLogoUrl(url);
        toast({ title: "Mídia Processada", description: "Identidade dinâmica aplicada com sucesso." });
      } catch (err) {
        toast({ variant: "destructive", title: "Erro no processamento" });
      } finally {
        setIsUploading(false);
      }
    } else {
      const reader = new FileReader();
      reader.addEventListener('load', () => { 
        setTempImage(reader.result as string); 
        setCropType(type); 
      });
      reader.readAsDataURL(file);
    }
  };

  const handleConfirmCrop = async () => {
    if (!tempImage || !cropType || !user || !storage || !croppedAreaPixels || !activeSlug) return;
    setIsUploading(true); setTempImage(null);
    try {
      const croppedBlob = await getCroppedImg(tempImage, croppedAreaPixels, cropType);
      const storageRef = ref(storage, `users/${user.uid}/b/${businessId}/pp/${cropType}_${Date.now()}.jpg`);
      await uploadBytes(storageRef, croppedBlob);
      const url = await getDownloadURL(storageRef);
      uploadedMedia.current.push(url);
      setLogoUrl(url);
    } catch (err) { toast({ variant: "destructive", title: "Erro no upload" }); } finally { setIsUploading(false); setCropType(null); }
  };

  const toggleSelection = (id: string) => {
    const isRemoving = selectedIds.includes(id);
    if (!isRemoving && selectedIds.length >= SELECTION_LIMIT) { toast({ variant: "destructive", title: "Limite atingido" }); return; }
    setSelectedIds(isRemoving ? selectedIds.filter(i => i !== id) : [...selectedIds, id]);
  };

  // Rascunho = o que está no formulário agora. Vai para o iframe (página real) e serve para saber se há mudança pendente.
  const draftPP = useMemo(() => ({
    selectedTestimonialIds: selectedIds,
    themeColor, secondaryColor, layout, logoUrl, heroTitle, heroSubtitle, testimonialsTitle, footerText, showLogo,
    whatsappEnabled, reviewInviteEnabled, whatsappNumber: normalizeBrWhatsapp(whatsappNumber) || '',
    externalSiteUrl, externalSiteButtonText, customSections, studio,
  }), [selectedIds, themeColor, secondaryColor, layout, logoUrl, heroTitle, heroSubtitle, testimonialsTitle, footerText, showLogo,
       whatsappEnabled, reviewInviteEnabled, whatsappNumber, externalSiteUrl, externalSiteButtonText, customSections, studio]);

  const previewRef = useRef<HTMLIFrameElement>(null);
  const draftRef = useRef(draftPP);
  draftRef.current = draftPP;
  useEffect(() => {
    const send = () => previewRef.current?.contentWindow?.postMessage({ type: 'proova-pp-draft', pp: draftRef.current }, window.location.origin);
    const onMsg = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === 'proova-pp-ready') send(); };
    window.addEventListener('message', onMsg);
    const t = setTimeout(send, 150); // pequena espera para não reenviar a cada tecla
    return () => { window.removeEventListener('message', onMsg); clearTimeout(t); };
  }, [draftPP]);

  // Alterações pendentes: compara o formulário com o último estado salvo/carregado.
  const formJson = useMemo(() => JSON.stringify([draftPP, slugEdit]), [draftPP, slugEdit]);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { if (hydrated && baseline === null) setBaseline(formJson); }, [hydrated, baseline, formJson]);
  // Conta sem página salva ainda: considera "carregado" depois de um instante.
  useEffect(() => {
    if (!activeSlug || hydrated) return;
    const t = setTimeout(() => setHydrated(true), 1500);
    return () => clearTimeout(t);
  }, [activeSlug, hydrated]);
  const isDirty = baseline !== null && formJson !== baseline;
  useUnsavedGuard(isDirty);

  const isVideoLogo = useMemo(() => {
    if (!logoUrl) return false;
    const url = logoUrl.toLowerCase();
    return url.includes('.mp4') || url.includes('.webm') || url.includes('.mov');
  }, [logoUrl]);

  const membershipLabel = useMemo(() => {
    const status = userData?.membershipStatus;
    if (status === 'enterprise') return 'ANUAL';
    if (status === 'gold') return 'MENSAL';
    if (status === 'starter') return 'STARTER';
    if (status === 'trial') return 'EM TESTE';
    if (status === 'expired') return 'EXPIRADO';
    return 'SEM PLANO';
  }, [userData]);

  if (authLoading || userDataLoading || testimonialsLoading) return <PageSkeleton />;

  // Props do painel de edição, montadas uma vez só (usadas no painel lateral e na gaveta do celular).
  const settingsProps = {
    themeColor,
    setThemeColor,
    secondaryColor,
    setSecondaryColor,
    layout,
    setLayout,
    logoUrl,
    setLogoUrl,
    heroTitle,
    setHeroTitle,
    heroSubtitle,
    setHeroSubtitle,
    testimonialsTitle,
    setTestimonialsTitle,
    footerText,
    setFooterText,
    showLogo,
    setShowLogo,
    whatsappEnabled,
    setWhatsappEnabled,
    reviewInviteEnabled,
    setReviewInviteEnabled,
    whatsappNumber,
    setWhatsappNumber,
    externalSiteUrl,
    setExternalSiteUrl,
    externalSiteButtonText,
    setExternalSiteButtonText,
    customSections,
    setCustomSections,
    studio,
    setStudio,
    googlePlaceId: userData?.googlePlaceId,
    caps,
    onFileSelect,
    isUploading,
    isGoldPlan,
    isAgency,
    logoInputRef,
    currentSlug: slugEdit,
    setSlugEdit,
    activeSlug,
    approvedTestimonials,
    selectedIds,
    toggleSelection,
    SELECTION_LIMIT,
    approvedCount: approvedTestimonials?.length ?? 0,
    isDirty,
    setSelection: setSelectedIds,
  };


  return (
    <div className="min-h-screen bg-muted/20 flex flex-col font-body w-full overflow-hidden text-foreground">
      <header className="bg-surface border-b h-16 md:h-20 flex items-center px-2 md:px-4 fixed top-0 w-full z-[120] shadow-sm backdrop-blur-md bg-surface/95">
        <div className="flex items-center gap-2 flex-1">
          <button 
            ref={toggleButtonRef}
            type="button"
            aria-label={isMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((o) => !o)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsMenuOpen(o => !o); } }}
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
          <Button 
            data-tour="e-view"
            variant="outline"
            className="flex h-10 md:h-12 px-3 md:px-6 rounded-xl font-bold gap-2 border-primary/20 text-primary hover:bg-primary/5 shadow-sm transition-all active:scale-95"
            disabled={!activeSlug}
            onClick={() => activeSlug && router.push(`/pp/${encodeURIComponent(activeSlug)}?voltar=1`)}
          >
            <Eye className="w-4 h-4" />
            <span className="hidden xs:inline">Visualizar</span>
          </Button>
          <Button 
            data-tour="e-save"
            onClick={handleSave} 
            disabled={isSaving || isUploading} 
            className={cn("relative flex h-10 md:h-12 px-3 md:px-6 rounded-xl font-bold gap-2 shadow-lg bg-primary hover:bg-primary/90 text-white transition-all active:scale-95", !isDirty && "opacity-80")}
          >
            {isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : isDirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            {isSaving ? 'Salvando…' : isDirty ? 'Salvar alterações' : 'Salvo'}
            {isDirty && !isSaving && <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-background animate-pulse" aria-hidden="true" />}
          </Button>
        </div>
      </header>

      {tour.open && <OnboardingTour steps={tourSteps} onFinish={tour.finish} />}
      <AppSideMenu companySlug={userData?.companySlug} open={isMenuOpen} onOpenChange={setIsMenuOpen} toggleRef={toggleButtonRef} companyName={userData?.companyName} membershipLabel={membershipLabel} isAdmin={userData?.isAdmin === true} />

      <main className="flex-1 flex overflow-hidden relative w-full h-full pt-16 md:pt-20">
        <aside data-tour="e-panel" className="hidden lg:flex w-[340px] bg-surface border-r flex flex-col shrink-0 h-full shadow-2xl z-50">
          <PublicPageSettings {...settingsProps} />
        </aside>

        <div className="flex-1 overflow-y-auto bg-muted/10 p-3 sm:p-5 flex flex-col">
           <div className="max-w-6xl mx-auto space-y-5 flex-1 flex flex-col w-full h-full">
              <header className="flex flex-col md:flex-row md:items-end justify-between gap-3 shrink-0">
                 <div className="space-y-1">
                    <h2 className="text-lg md:text-xl font-black font-headline tracking-tight">Editor de página pública</h2>
                    <p className="text-[11px] text-muted-foreground font-medium">Visualize suas alterações em tempo real.</p>
                    <button type="button" onClick={tour.start} className="mt-1 text-xs font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1.5"><CircleHelp className="w-3.5 h-3.5" /> Como funciona</button>
                 </div>
                 <div className="flex items-center gap-4">
                    <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
                      <SheetTrigger asChild>
                         <Button data-tour="e-panel-btn" variant="outline" className="lg:hidden h-12 rounded-xl font-black uppercase tracking-widest text-xs gap-2 border-primary/20 text-primary shadow-sm bg-background"><Palette className="w-4 h-4" /> Menu de Edição</Button>
                      </SheetTrigger>
                      <SheetContent ref={swipe.ref} onTouchStart={swipe.onTouchStart} onTouchMove={swipe.onTouchMove} onTouchEnd={swipe.onTouchEnd} onTouchCancel={swipe.onTouchCancel} side="left" className="p-0 w-full sm:max-w-xs border-none shadow-2xl overflow-hidden">
                         <SheetHeader className="sr-only">
                           <SheetTitle>Painel de edição</SheetTitle>
                           <SheetDescription>Configurações avançadas da sua página de autoridade.</SheetDescription>
                         </SheetHeader>
                         <PublicPageSettings {...settingsProps} onClose={() => setIsSheetOpen(false)} />
                      </SheetContent>
                    </Sheet>
                 </div>
              </header>

              <div className="flex-1 flex flex-col items-center justify-center min-h-0 py-8 md:py-12">
                  <div className="w-full max-w-sm flex flex-col gap-3 shrink-0 mb-6 px-1">
                    <div className="flex items-center gap-2.5 opacity-60">
                      <div className="p-1.5 rounded-lg bg-primary/10 text-primary"><Monitor className="w-4 h-4" /></div>
                      <h3 className="text-xs font-black uppercase tracking-[0.2em]">Pré-visualização · página real</h3>
                    </div>
                  </div>
                  
                  <div data-tour="e-preview" className="relative w-full max-w-[360px] flex-1 bg-background rounded-[3rem] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] border-[10px] border-muted overflow-hidden flex flex-col aspect-[9/19] scale-[0.85] sm:scale-100 transition-all duration-700 ring-1 ring-primary/5">
                    {activeSlug ? (
                      <iframe
                        ref={previewRef}
                        title="Pré-visualização da página pública"
                        src={`/pp/${encodeURIComponent(activeSlug)}?preview=1`}
                        className="w-full h-full flex-1 border-0 bg-background"
                      />
                    ) : (
                      <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground p-6 text-center">Defina o nome da empresa para ver a página.</div>
                    )}
                  </div>
              </div>
           </div>
        </div>
      </main>

      <Dialog open={!!tempImage} onOpenChange={(open) => !open && setTempImage(null)}>
        <DialogContent className="sm:max-w-2xl h-[70vh] flex flex-col p-0 overflow-hidden rounded-[2.5rem] border-none shadow-2xl">
          <DialogHeader className="p-6 bg-background border-b shrink-0"><DialogTitle className="font-black uppercase tracking-tight">Recortar Identidade</DialogTitle></DialogHeader>
          <div className="flex-1 relative bg-black">{tempImage && <Cropper image={tempImage} crop={crop} zoom={zoom} aspect={1} onCropChange={setCrop} onCropComplete={(a, p) => setCroppedAreaPixels(p)} onZoomChange={setZoom} />}</div>
          <div className="p-6 border-t bg-background shrink-0 space-y-6">
            <Slider value={[zoom]} min={1} max={3} step={0.1} onValueChange={(vals) => setZoom(vals[0])} />
            <DialogFooter className="gap-3"><Button variant="ghost" onClick={() => setTempImage(null)} className="font-bold uppercase text-xs">Cancelar</Button><Button onClick={handleConfirmCrop} className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-xs bg-primary shadow-lg">Confirmar Recorte</Button></DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

async function getCroppedImg(imageSrc: string, pixelCrop: any, type: string): Promise<Blob> {
  const image = new (window as any).Image(); image.src = imageSrc;
  await new Promise((resolve) => (image.onload = resolve));
  const canvas = document.createElement('canvas'); canvas.width = pixelCrop.width; canvas.height = pixelCrop.height;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error();
  ctx.drawImage(image, pixelCrop.x, pixelCrop.y, pixelCrop.width, pixelCrop.height, 0, 0, pixelCrop.width, pixelCrop.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob!), 'image/jpeg', 0.9));
}
