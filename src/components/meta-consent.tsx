'use client';
import { MARKETING_PATHS } from '@/lib/attribution';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { allowed, pixel, pixelId, preference, revoke, syncMeta } from '@/lib/meta-pixel';

export function MetaConsent() {
  const path = usePathname();
  const { user } = useUser();
  const [ask, setAsk] = useState(false);
  const last = useRef('');
  useEffect(() => {
    setAsk(false);
    if (!pixelId || !MARKETING_PATHS.includes(path)) {
      last.current = '';
      return;
    }
    try {
      if (allowed() && last.current !== path) {
        pixel('PageView');
        last.current = path;
      } else if (!localStorage.getItem(preference) && !localStorage.getItem('proova_notrack')) setAsk(true);
    } catch { /* Sem armazenamento, sem Pixel. */ }
  }, [path]);
  if (!ask) return null;
  return <aside aria-label="Publicidade" className="fixed bottom-4 inset-x-4 z-[100] mx-auto max-w-lg rounded-2xl border bg-background p-4 text-sm text-foreground shadow-xl">
    Podemos usar cookies da Meta para medir anúncios? Se aceitar, compartilhamos visitas, cadastro, início de checkout e compras, incluindo identificadores e e-mail em hash. Você pode mudar sua escolha em <a className="underline" href="/privacy#meta">Privacidade</a>.
    <div className="mt-3 flex gap-3">
      {['Recusar', 'Aceitar'].map(label => <button key={label} className="flex-1 rounded-xl border py-2 font-semibold hover:bg-muted" onClick={() => {
        const yes = label === 'Aceitar';
        localStorage.setItem(preference, yes ? 'yes' : 'no');
        setAsk(false);
        if (yes) { pixel('PageView'); last.current = path; }
        else void syncMeta(user);
      }}>{label}</button>)}
    </div>
  </aside>;
}

export function MetaPrivacy() {
  const { user } = useUser();
  const [msg, setMsg] = useState('');
  if (!pixelId) return null;
  return <section id="meta" className="scroll-mt-32 space-y-3">
    <h2 className="font-bold">Publicidade da Meta</h2>
    <p>Com sua autorização, o Pixel registra visitas, cadastro e início de checkout. Para medir anúncios, a API de Conversões envia à Meta o valor da compra confirmada, identificadores de clique e navegador e hashes do e-mail e dos identificadores da conta e do pedido. A escolha vale neste navegador. Para cancelar também o envio de uma compra pendente, recuse com a conta conectada.</p>
    {['Recusar', 'Aceitar'].map(label => <button key={label} className="mr-2 rounded-xl border p-3" onClick={async () => {
      const yes = label === 'Aceitar';
      localStorage.setItem(preference, yes ? 'yes' : 'no');
      if (!yes) revoke();
      setMsg(yes || await syncMeta(user) ? 'Preferência salva.' : 'Recusado neste navegador. Tente novamente para atualizar a conta.');
    }}>{label}</button>)}
    <p role="status">{msg}</p>
  </section>;
}
