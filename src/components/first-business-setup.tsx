'use client';

import { useState, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import type { Business } from '@/lib/business';
import { searchGooglePlaces } from '@/app/actions/maps-actions';
import { saveGooglePlace } from '@/lib/google-place-client';
import { validLocation } from '@/lib/initial-setup';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowRight, Building2, Check, ChevronRight, Link2, Loader2, MapPin, MapPinned, Search } from 'lucide-react';

type Place = { name: string; address: string; place_id: string; isMock?: boolean };

export function FirstBusinessSetup({ user, business, onSaved, children }: {
  user: User;
  business: Business | null;
  children: ReactNode;
  onSaved: () => void;
}) {
  const [city, setCity] = useState(business?.city || '');
  const [state, setState] = useState(business?.state || '');
  const [query, setQuery] = useState(business?.companyName || '');
  const [places, setPlaces] = useState<Place[]>([]);
  const [selected, setSelected] = useState<Place | null>(null);
  const [link, setLink] = useState(business?.googleMapsUrl || '');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const ready = validLocation(city, state);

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

  const steps = [
    { title: 'Empresa', detail: business?.companyName || 'Nome e setor de atuação', done: !!business },
    { title: 'Localização', detail: ready ? `${city.trim()} · ${state}` : 'Cidade e UF', done: ready },
    { title: 'Google Maps', detail: selected?.name || (link.trim() ? 'Link informado' : 'Opcional'), done: !!selected },
  ];
  const field = 'h-12 min-w-0 rounded-xl border-neutral-200 bg-white dark:border-white/15 dark:bg-black/30';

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

      <div className="min-w-0 rounded-3xl border border-black/5 bg-white p-5 shadow-[0_16px_60px_-30px_rgba(94,42,0,0.22)] dark:border-white/10 dark:bg-neutral-950 dark:shadow-none sm:p-8">
        {!business ? (
          <section className="space-y-5">
            <h2 className="flex items-center gap-3 text-2xl">
              <Building2 className="size-6 text-orange-500" /> Criar empresa
            </h2>
            <p className="text-sm text-foreground/70">Depois de criar a empresa, informe a localização e escolha se quer vincular o Google Maps.</p>
            {children}
          </section>
        ) : (
          <fieldset disabled={saving} className="min-w-0 space-y-6" onChange={() => setError('')}>
            <section className="space-y-4">
              <h2 className="flex items-center gap-3 text-2xl">
                <MapPin className="size-6 text-orange-500" /> Localização
              </h2>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <div className="space-y-2">
                  <Label htmlFor="setup-city">Cidade</Label>
                  <Input id="setup-city" className={field} value={city} maxLength={80} placeholder="São Paulo"
                    onChange={e => setCity(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="setup-state">UF</Label>
                  <Input id="setup-state" className={field} value={state} placeholder="SP" maxLength={2}
                    onChange={e => setState(e.target.value.toUpperCase())} />
                </div>
              </div>
              {!ready && <p className="text-sm text-foreground/70">Informe a cidade e a sigla do estado para salvar.</p>}
            </section>

            <section className="space-y-4 border-t pt-6">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="flex items-center gap-3 text-2xl">
                  <MapPinned className="size-6 text-orange-500" /> Google Maps
                </h2>
                <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-xs font-medium text-foreground/70">Opcional</span>
              </div>
              {selected ? (
                <div className="space-y-2 rounded-xl border border-orange-500/50 p-4">
                  <p className="flex items-center gap-2 font-semibold">
                    <Check className="size-4 shrink-0 text-orange-500" />{selected.name}
                  </p>
                  <p className="text-sm">{selected.address}</p>
                  <Button type="button" variant="outline" onClick={() => setSelected(null)}>Trocar perfil</Button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="setup-search">Nome da empresa no Google Maps</Label>
                    <div className="flex flex-col gap-2 min-[370px]:flex-row">
                      <Input id="setup-search" className={field} value={query} placeholder="Nome da empresa"
                        disabled={searching} onChange={e => { setQuery(e.target.value); setPlaces([]); setNotice(''); }}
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
                    <div className="max-h-56 divide-y overflow-y-auto rounded-xl border">
                      {places.map(p => (
                        <button key={p.place_id} type="button"
                          className="group flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-orange-500/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                          onClick={() => { setSelected(p); setLink(''); setError(''); }}>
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
                  <div className="space-y-2 rounded-2xl bg-orange-50 p-4 dark:bg-orange-500/[0.07]">
                    <Label htmlFor="setup-link" className="flex items-center gap-2 font-semibold">
                      <Link2 className="size-4 text-orange-600 dark:text-orange-400" /> Link do Google Maps
                    </Label>
                    <p id="setup-link-help" className="text-sm leading-relaxed text-foreground/75">
                      Sua empresa não apareceu na busca? Se tiver o link do perfil no Google Maps, cole-o abaixo.
                      Para copiar, abra o perfil e escolha <strong>Compartilhar → Copiar link</strong>.
                    </p>
                    <Input id="setup-link" aria-describedby="setup-link-help" type="url" className={field}
                      value={link} placeholder="https://maps.app.goo.gl/…"
                      onChange={e => setLink(e.target.value)} />
                  </div>
                </>
              )}
            </section>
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
