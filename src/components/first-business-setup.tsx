'use client';

import { useState } from 'react';
import type { User } from 'firebase/auth';
import type { Business } from '@/lib/business';
import { searchGooglePlaces } from '@/app/actions/maps-actions';
import { saveGooglePlace } from '@/lib/google-place-client';
import { validLocation } from '@/lib/initial-setup';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CheckCircle2, Loader2, Save } from 'lucide-react';

type Place = { name: string; address: string; place_id: string; isMock?: boolean };

export function FirstBusinessSetup({ user, business, onSaved }: {
  user: User;
  business: Business;
  onSaved: () => void;
}) {
  const [city, setCity] = useState(business.city || '');
  const [state, setState] = useState(business.state || '');
  const [query, setQuery] = useState(business.companyName);
  const [places, setPlaces] = useState<Place[]>([]);
  const [selected, setSelected] = useState<Place | null>(null);
  const [link, setLink] = useState(business.googleMapsUrl || '');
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
      if (!matches.length) setNotice('Nenhum resultado. Tente outro nome ou cole o link abaixo.');
    } catch {
      setNotice('Busca indisponível. Você pode colar o link abaixo.');
    } finally {
      setSearching(false);
    }
  }

  async function save() {
    if (!ready || saving || searching) return;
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

  return (
    <fieldset disabled={saving} className="min-w-0 space-y-6" onChange={() => setError('')}>
      <section className="space-y-4 border-t pt-6">
        <h2 className="font-bold">2. Localização</h2>
        <div className="grid grid-cols-[1fr_5rem] gap-3">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="setup-city">Cidade</Label>
            <Input id="setup-city" value={city} maxLength={80} placeholder="São Paulo"
              onChange={e => setCity(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="setup-state">UF</Label>
            <Input id="setup-state" value={state} placeholder="SP" maxLength={2}
              onChange={e => setState(e.target.value.toUpperCase())} />
          </div>
        </div>
        {!ready && <p className="text-sm text-muted-foreground">Informe a cidade e a sigla do estado para salvar.</p>}
      </section>
      <section className="space-y-4 border-t pt-6">
        <h2 className="font-bold">3. Google Maps <span className="text-sm font-normal text-muted-foreground">(opcional)</span></h2>
        <p className="text-sm text-muted-foreground">Selecione o perfil da empresa ou cole o link. Você também pode vincular o perfil depois em Configurações.</p>
        {selected ? (
          <div className="rounded-xl border border-primary/40 p-4 space-y-2">
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-4 text-primary" />{selected.name}</p>
            <p className="text-sm">{selected.address}</p>
            <Button variant="outline" onClick={() => setSelected(null)}>Trocar perfil</Button>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <Input aria-label="Nome da empresa no Google Maps" className="min-w-0" value={query}
                disabled={searching} onChange={e => { setQuery(e.target.value); setPlaces([]); }}
                onKeyDown={e => { if (e.key === 'Enter') void search(); }} />
              <Button variant="outline" disabled={!query.trim() || searching} onClick={search}>{searching ? 'Buscando…' : 'Buscar'}</Button>
            </div>
            {notice && <p role="status" className="text-sm">{notice}</p>}
            {places.map(p => (
              <button key={p.place_id} type="button" className="block w-full rounded-xl border p-3 text-left hover:border-primary"
                onClick={() => { setSelected(p); setLink(''); setError(''); }}>
                <strong>{p.name}</strong>
                <span className="block text-sm text-muted-foreground">{p.address}</span>
              </button>
            ))}
            <div className="space-y-2">
              <Label htmlFor="setup-link">Link do Google Maps</Label>
              <Input id="setup-link" type="url" value={link} placeholder="https://maps.app.goo.gl/…"
                onChange={e => setLink(e.target.value)} />
            </div>
          </>
        )}
      </section>
      {error && <p role="alert" className="text-sm font-medium">{error}</p>}
      <Button className="h-12 w-full gap-2 rounded-xl font-bold" disabled={!ready || searching || saving} onClick={save}>
        {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        {saving ? 'Salvando…' : 'Salvar e ir para o painel'}
      </Button>
    </fieldset>
  );
}
