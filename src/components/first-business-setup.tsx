'use client';

import type { SetupDraft } from '@/hooks/use-setup-draft';
import { useEffect, useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import type { Business } from '@/lib/business';
import { searchGooglePlaces } from '@/app/actions/maps-actions';
import { saveGooglePlace } from '@/lib/google-place-client';
import { validLocation } from '@/lib/initial-setup';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowRight, Building2, Check, ChevronRight, Link2, Loader2, MapPin, MapPinned, Search, X } from 'lucide-react';

type Place = { name: string; address: string; place_id: string; isMock?: boolean };

function SetupCard({ title, icon, optional, children }: {
  title: string;
  icon: ReactNode;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 rounded-[2rem] border-none shadow-xl overflow-hidden bg-surface">
      <CardHeader className="p-6 pb-4 md:p-8 md:pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle role="heading" aria-level={2} className="flex items-center gap-2 text-base font-black uppercase tracking-tight md:text-lg">
            {icon}{title}
          </CardTitle>
          {optional && <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-xs font-medium text-foreground/70">Opcional</span>}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-6 pt-0 md:p-8 md:pt-0">{children}</CardContent>
    </Card>
  );
}

export function FirstBusinessSetup({ user, business, onSaved, children, draft }: {
  draft: SetupDraft;
  user: User;
  business: Business | null;
  children: ReactNode;
  onSaved: () => void;
}) {
  const { fields, edit } = draft;
  const city = fields.city ?? business?.city ?? '';
  const state = fields.state ?? business?.state ?? '';
  const query = fields.query ?? business?.companyName ?? '';
  const selected = fields.selected ?? null;
  const link = fields.link ?? business?.googleMapsUrl ?? '';
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const ready = validLocation(city, state);

  useEffect(() => {
    setPlaces([]);
    setNotice('');
  }, [query, city, state]);

  async function search() {
    if (!query.trim() || searching || saving) return;
    setSearching(true);
    setNotice('');
    setPlaces([]);
    try {
      const results: Place[] = await searchGooglePlaces(query.trim(), city.trim(), state);
      const matches = results.filter(p => !p.isMock && p.place_id);
      setPlaces(matches);
      if (!matches.length) setNotice('Nenhum resultado. Confira o nome e a cidade.');
    } catch {
      setNotice('A busca está indisponível agora.');
    } finally {
      setSearching(false);
    }
  }

  async function save() {
    if (!business || !ready || saving || searching) return;
    setSaving(true);
    setError('');
    try {
      const google = selected ? { placeId: selected.place_id }
        : link.trim() ? { url: link.trim() } : { skipGoogle: true as const };
      await saveGooglePlace(user, { finishSetup: true, city: city.trim(), state, ...google }, business.id);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar. Tente novamente.');
      setSaving(false);
    }
  }

  if (business?.initialSetupPending === false && !saving) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-5 py-12 text-center">
        <p>Configuração concluída em outro aparelho.</p>
        <a className="font-bold underline" href="/dash">Ir para o painel</a>
      </main>
    );
  }

  const steps = [
    { title: 'Empresa', detail: business?.companyName || 'Nome e setor de atuação', done: !!business },
    { title: 'Localização', detail: ready ? `${city.trim()} · ${state}` : 'Cidade e UF', done: ready },
    { title: 'Google Maps', detail: selected?.name || (link.trim() ? 'Link informado' : 'Opcional'), done: !!selected },
  ];
  const field = 'h-12 min-w-0 rounded-xl bg-background border-input font-bold md:text-xs shadow-none';
  const label = 'ml-1 text-[10px] font-black uppercase tracking-wide text-foreground/70';

  return (
    <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 pb-14 pt-4 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] lg:gap-14 lg:pt-10">
      <div className="min-w-0 lg:pt-5">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-orange-800 dark:text-orange-400">
          <span className="h-0.5 w-6 bg-orange-500" />Configuração inicial
        </p>
        <h1 className="mt-3 text-3xl leading-tight sm:text-4xl lg:text-5xl lg:leading-[1.1]">
          Configure sua empresa
        </h1>
        <ol aria-label="Etapas da configuração" className="mt-9 hidden space-y-7 lg:block">
          {steps.map(({ title, detail, done }, index) => (
            <li key={title} className="relative flex items-start gap-4">
              {index < 2 && <span className="absolute left-5 top-11 h-[calc(100%-1.25rem)] w-px bg-foreground/15" />}
              <span className={done
                ? 'grid size-10 shrink-0 place-items-center rounded-full bg-orange-500 text-black'
                : 'grid size-10 shrink-0 place-items-center rounded-full border border-foreground/20 text-sm font-bold'}>
                {done ? <Check aria-label="Preenchido" className="size-5" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{title}</p>
                <p className="mt-0.5 break-words text-sm text-foreground/70">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
        {business && (
          <p className="mt-3 flex items-center gap-2 text-sm lg:hidden">
            <Check className="size-4 shrink-0 text-orange-600 dark:text-orange-400" />
            <span className="min-w-0 break-words">{business.companyName} cadastrada</span>
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-3">
        {!saving && (
          <div role="status" className="text-sm text-foreground/75">
            {draft.status === 'error' ? (
              <>Não foi possível sincronizar o rascunho.{' '}
                <button type="button" className="font-bold underline" onClick={draft.retry}>Tentar novamente</button>
              </>
            ) : draft.status === 'saving' ? 'Salvando rascunho…'
              : draft.status === 'saved' ? 'Rascunho salvo na sua conta.'
              : 'O rascunho é salvo automaticamente na sua conta.'}
          </div>
        )}
        {!business ? (
          <SetupCard title="Criar empresa" icon={<Building2 className="size-5 text-primary" />}>
            <p className="text-xs font-medium text-foreground/70">Depois de criar a empresa, informe a localização e escolha se quer vincular o Google Maps.</p>
            {children}
          </SetupCard>
        ) : (
          <fieldset disabled={saving} className="min-w-0 space-y-6" onChange={() => setError('')}>
            <SetupCard title="Localização" icon={<MapPin className="size-5 text-primary" />}>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <div className="space-y-2">
                  <Label htmlFor="setup-city" className={label}>Cidade</Label>
                  <Input id="setup-city" className={field} value={city} maxLength={80} placeholder="São Paulo"
                    onChange={e => edit({ city: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="setup-state" className={label}>UF</Label>
                  <Input id="setup-state" className={field} value={state} placeholder="SP" maxLength={2}
                    onChange={e => edit({ state: e.target.value.toUpperCase() })} />
                </div>
              </div>
              {!ready && <p className="text-sm text-foreground/70">Informe a cidade e a sigla do estado para salvar.</p>}
            </SetupCard>

            <SetupCard title="Google Maps" icon={<MapPinned className="size-5 text-primary" />} optional>
              {selected ? (
                <div className="relative flex items-center gap-4 rounded-2xl bg-green-700 p-4 pr-12 text-white sm:p-5 sm:pr-14">
                  <MapPin aria-hidden="true" className="hidden size-6 shrink-0 sm:block" />
                  <div className="min-w-0 break-words">
                    <p className="text-[10px] font-black uppercase tracking-widest text-green-100">
                      Perfil selecionado
                    </p>
                    <p className="mt-1 text-sm font-black uppercase tracking-tight">{selected.name}</p>
                    <p className="mt-1 text-xs leading-relaxed">{selected.address}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remover seleção de ${selected.name}`}
                    title="Remover seleção"
                    className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                    onClick={() => { edit({ selected: null, link: '' }); setError(''); }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="setup-search" className={label}>Nome da empresa no Google Maps</Label>
                    <div className="flex flex-col gap-2 min-[370px]:flex-row">
                      <Input id="setup-search" maxLength={200} autoFocus={places.length > 0} className={field} value={query} placeholder="Nome da empresa"
                        disabled={searching} onChange={e => edit({ query: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') void search(); }} />
                      <Button type="button" disabled={!query.trim() || searching} onClick={search} aria-busy={searching}
                        className="h-12 shrink-0 rounded-xl bg-gradient-to-r from-[#f36a0b] to-[#ffa33b] px-4 font-bold text-black shadow-sm transition-[filter] hover:brightness-110 active:brightness-95 sm:px-6">
                        {searching ? <Loader2 className="animate-spin" /> : <Search aria-hidden="true" />}
                        {searching ? 'Buscando…' : 'Buscar'}
                      </Button>
                    </div>
                  </div>
                  {notice && <p role="status" className="text-sm text-foreground/70">{notice}</p>}
                  {places.length > 0 && (
                    <div className="max-h-56 divide-y overflow-y-auto rounded-2xl border bg-muted/20">
                      {places.map(p => (
                        <button key={p.place_id} type="button"
                          className="group flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-orange-500/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                          onClick={() => {
                            edit({ selected: { name: p.name, address: p.address || '', place_id: p.place_id }, link: '' });
                            setError('');
                          }}>
                          <MapPin className="size-4 shrink-0 text-orange-500" />
                          <span className="min-w-0 break-words text-sm">
                            <strong>{p.name}</strong>
                            <span className="mt-1 block text-xs leading-relaxed text-foreground/70">{p.address}</span>
                          </span>
                          <ChevronRight className="ml-auto size-4 shrink-0 text-foreground/50 group-hover:text-orange-500" />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="space-y-2 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                    <Label htmlFor="setup-link" className="flex items-center gap-2 text-xs font-black uppercase tracking-tight">
                      <Link2 className="size-4 text-orange-600 dark:text-orange-400" /> Link do Google Maps
                    </Label>
                    <p id="setup-link-help" className="text-sm leading-relaxed text-foreground/75">
                      Sua empresa não apareceu na busca? Se tiver o link do perfil no Google Maps, cole-o abaixo.
                      Para copiar, abra o perfil e escolha <strong>Compartilhar → Copiar link</strong>.
                    </p>
                    <Input id="setup-link" maxLength={2048} aria-describedby="setup-link-help" type="url" className={field}
                      value={link} placeholder="https://maps.app.goo.gl/…"
                      onChange={e => edit({ link: e.target.value, selected: null })} />
                  </div>
                </>
              )}
            </SetupCard>
            {error && <p role="alert" className="text-sm font-medium">{error}</p>}
            <Button type="button" className="h-12 w-full rounded-xl bg-foreground font-bold text-background hover:bg-foreground/90"
              disabled={!ready || searching || saving} onClick={save}>
              {saving ? 'Salvando…' : 'Salvar e ir para o painel'}
              {saving ? <Loader2 className="animate-spin" /> : <ArrowRight aria-hidden="true" />}
            </Button>
          </fieldset>
        )}
      </div>
    </main>
  );
}
