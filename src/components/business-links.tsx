'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Globe, Link2, QrCode, Settings, X } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { vocabFor, type Business } from '@/lib/business';
import { trackEvent } from '@/lib/track';
import { LinkShareBox } from './link-share-box';
import { Switch } from './ui/switch';

type Props = {
  panel: 'coleta' | 'pagina-publica';
  business: Business;
  uid: string;
  source?: string;
  canRemind: boolean;
  reminderEnabled: boolean;
  onClose: () => void;
  onQr: () => void;
  onEdit: () => void;
  children: ReactNode;
};

export function BusinessLinks({ source, panel, business, uid, canRemind, reminderEnabled, onClose, onQr, onEdit, children }: Props) {
  const db = useFirestore();
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const collect = panel === 'coleta';
  const Icon = collect ? Link2 : Globe;
  const url = `${window.location.origin}/${collect ? 'c' : 'pp'}/${business.companySlug}`;

  useEffect(() => {
    const el = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = previous;
    };
  }, []);

  function markShared() {
    trackEvent('link_copied', undefined, source || 'sem-origem');
    if (db && !business.firstLinkSharedAt) {
      updateDoc(doc(db, 'businesses', business.id), { firstLinkSharedAt: serverTimestamp() }).catch(() => {});
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Link copiado!');
      if (collect) markShared();
    } catch {
      setNotice('Não foi possível copiar. Abra o link e copie o endereço.');
    }
  }

  async function toggleReminder(enabled: boolean) {
    if (!db || saving) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', uid), { reminderPush: enabled });
      setNotice(enabled ? 'Lembrete ligado.' : 'Lembrete desligado.');
    } catch {
      setNotice('Não foi possível salvar o lembrete.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="business-links-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background p-0 text-foreground">
      <div className="mx-auto w-full max-w-lg px-3 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-16">
        <header className="mb-3 flex items-center gap-2 sm:mb-5">
          <Icon aria-hidden className="size-5 shrink-0 text-primary" />
          <h2 id="business-links-title" className="flex-1 font-headline text-xl font-bold sm:text-3xl">
            {collect ? 'Link de coleta' : 'Página pública'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted">
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-3 rounded-3xl bg-surface p-3 shadow-lg sm:space-y-5 sm:p-6">
          <p className="text-sm leading-snug text-muted-foreground">
            {collect ? `Peça uma opinião sincera a todos os seus ${vocabFor(business.businessType).clientes}.`
              : 'Compartilhe sua página de depoimentos ou coloque o link na bio do Instagram.'}
          </p>
          <LinkShareBox url={url} label={collect ? 'Link de coleta' : 'Link da página pública'}
            shareMessage={collect ? 'Conta pra gente como foi seu atendimento, leva menos de 1 minuto:' : 'Veja os depoimentos de quem já passou por aqui:'}
            onCopy={copy} onShare={markShared} />
          <button type="button" onClick={collect ? onQr : onEdit}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/20 text-xs font-bold text-primary hover:bg-primary/5">
            {collect ? <><QrCode className="size-4" /> QR Code de balcão</> : <><Settings className="size-4" /> Configurar temas</>}
          </button>
          {collect && <p className="text-xs leading-snug text-muted-foreground">
            Com o Google Maps vinculado, todos recebem o convite para avaliar no Google, independentemente da nota.
          </p>}
          {collect && canRemind && (
            <div className="flex items-center gap-2 border-t pt-3">
              <div className="flex-1">
                <p className="text-xs font-bold">Lembrete no celular</p>
                <p className="text-xs text-muted-foreground">De segunda a sexta, às 9h.</p>
              </div>
              <Switch checked={reminderEnabled} disabled={saving} onCheckedChange={toggleReminder} aria-label="Lembrete diário" />
            </div>
          )}
          {notice && <p role="status" className="text-xs font-semibold">{notice}</p>}
        </div>
      </div>
      {children}
    </dialog>
  );
}
