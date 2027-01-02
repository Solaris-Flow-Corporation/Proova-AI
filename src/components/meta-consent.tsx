'use client';
import { adsEnabled, adsPreference, chooseGoogle, googlePage, syncGoogle } from '@/lib/google-ads';
import { MARKETING_PATHS } from '@/lib/attribution';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { allowed, pixel, pixelId, preference, revoke, syncMeta } from '@/lib/meta-pixel';

export function MetaConsent({ googleLive }: { googleLive: boolean }) {
  const path = usePathname();
  const { user } = useUser();
  const [ask, setAsk] = useState({ meta: false, google: false });
  const last = useRef('');
  useEffect(() => {
    googlePage(path, googleLive);
    setAsk({ meta: false, google: false });
    if (!MARKETING_PATHS.includes(path)) {
      last.current = '';
      return;
    }
    try {
      if (localStorage.getItem('proova_notrack')) return;
      if (allowed() && last.current !== path) {
        pixel('PageView');
        last.current = path;
      }
      setAsk({
        meta: !!pixelId && !localStorage.getItem(preference),
        google: adsEnabled && !localStorage.getItem(adsPreference),
      });
    } catch {
      /* Sem armazenamento, sem publicidade. */
    }
  }, [path, googleLive]);
  if (!ask.meta && !ask.google) return null;
  return (
    <aside
      aria-label="Publicidade"
      className="fixed bottom-4 inset-x-4 z-[100] mx-auto max-w-lg rounded-2xl border bg-background p-4 text-sm text-foreground shadow-xl max-h-[60dvh] overflow-auto"
    >
      Podemos usar cookies para medir anúncios?{' '}
      {ask.google &&
        'O Google Ads recebe visitas, uso do gerador, cadastro, checkout e compras com identificadores de clique e pedido.'}{' '}
      {ask.meta &&
        'A Meta recebe visitas, cadastro, checkout e compras com identificadores e e-mail em hash.'}{' '}
      Você pode escolher separadamente em{' '}
      <a className="underline" href="/privacy#publicidade">
        Privacidade
      </a>
      .
      <div className="mt-3 flex gap-3">
        {['Recusar', 'Aceitar'].map((label) => (
          <button
            key={label}
            className="flex-1 rounded-xl border py-2 font-semibold hover:bg-muted"
            onClick={() => {
              const yes = label === 'Aceitar';
              try {
                if (ask.google) {
                  chooseGoogle(yes);
                  if (!yes) void syncGoogle(user);
                }
                if (ask.meta) {
                  localStorage.setItem(preference, yes ? 'yes' : 'no');
                  if (yes) {
                    pixel('PageView');
                    last.current = path;
                  } else void syncMeta(user);
                }
              } catch {
                /* Armazenamento bloqueado. */
              }
              setAsk({ meta: false, google: false });
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </aside>
  );
}

export function GooglePrivacy() {
  const { user } = useUser();
  const [msg, setMsg] = useState('');
  if (!adsEnabled) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-bold">Medição pelo Google Ads</h2>
      <p>
        Com sua autorização, a tag do Google utiliza cookies para medir visitas, geração e download do QR
        Code, cadastros e início do checkout. A personalização de anúncios fica desativada. Guardamos o
        identificador do clique (GCLID, GBRAID ou WBRAID) no navegador por até 30 dias. Ao iniciar o
        pagamento, vinculamos o clique à conta por até 24 horas. Para medir a primeira assinatura, enviamos ao
        Google o clique, a data, o valor, a moeda e um identificador do pedido em hash.
      </p>
      <p>
        Você pode mudar a escolha neste navegador. Para cancelar também um envio pendente, recuse com a conta
        conectada. A revogação não desfaz envios já realizados.{' '}
        <a className="underline" href="https://policies.google.com/technologies/ads">
          Política de anúncios do Google
        </a>
        .
      </p>
      {['Recusar', 'Aceitar'].map((label) => (
        <button
          key={label}
          className="mr-2 rounded-xl border p-3"
          onClick={async () => {
            const yes = label === 'Aceitar';
            try {
              chooseGoogle(yes);
              setMsg(
                yes || (await syncGoogle(user))
                  ? 'Preferência salva.'
                  : 'Recusado neste navegador. Tente novamente para atualizar a conta.',
              );
            } catch {
              setMsg('Não foi possível salvar a preferência neste navegador.');
            }
          }}
        >
          {label}
        </button>
      ))}
      <p role="status">{msg}</p>
    </section>
  );
}

export function MetaPrivacy() {
  const { user } = useUser();
  const [msg, setMsg] = useState('');
  if (!pixelId) return null;
  return (
    <section id="meta" className="scroll-mt-32 space-y-3">
      <h2 className="font-bold">Publicidade da Meta</h2>
      <p>
        Com sua autorização, o Pixel registra visitas, cadastro e início de checkout. Para medir anúncios, a
        API de Conversões envia à Meta o valor da compra confirmada, identificadores de clique e navegador e
        hashes do e-mail e dos identificadores da conta e do pedido. A escolha vale neste navegador. Para
        cancelar também o envio de uma compra pendente, recuse com a conta conectada.
      </p>
      {['Recusar', 'Aceitar'].map((label) => (
        <button
          key={label}
          className="mr-2 rounded-xl border p-3"
          onClick={async () => {
            const yes = label === 'Aceitar';
            localStorage.setItem(preference, yes ? 'yes' : 'no');
            if (!yes) revoke();
            setMsg(
              yes || (await syncMeta(user))
                ? 'Preferência salva.'
                : 'Recusado neste navegador. Tente novamente para atualizar a conta.',
            );
          }}
        >
          {label}
        </button>
      ))}
      <p role="status">{msg}</p>
    </section>
  );
}
