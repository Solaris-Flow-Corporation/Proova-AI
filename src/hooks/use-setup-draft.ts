'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import { needsInitialSetup } from '@/lib/initial-setup';
import { BUSINESS_TYPES } from '@/lib/business';

type Place = { place_id: string; name: string; address: string };
type Fields = {
  name: string;
  type: string;
  city: string;
  state: string;
  query: string;
  link: string;
  selected: Place | null;
};
type Patch = Partial<Fields>;
type Draft = { businessId: string | null; revision: number; fields: Patch };

function readDraft(raw: any, businessId: string | null): Draft {
  const fields: Patch = {};
  const data = raw?.businessId === businessId ? raw : null;
  const input = data?.fields;
  for (const key of ['name', 'city', 'state', 'query', 'link'] as const) {
    if (typeof input?.[key] === 'string') fields[key] = input[key];
  }
  if (BUSINESS_TYPES.some(t => t.value === input?.type)) fields.type = input.type;
  const place = input?.selected;
  if (place && typeof place.name === 'string' && typeof place.address === 'string' &&
      typeof place.place_id === 'string' && place.place_id) {
    fields.selected = { name: place.name, address: place.address, place_id: place.place_id };
    fields.link = '';
  }
  return { businessId, fields, revision: Number.isSafeInteger(data?.revision) ? data.revision : 0 };
}

// O perfil é privado. Nunca publicar campos incompletos em businesses.
async function commit(db: Firestore, uid: string, businessId: string | null, patch: Patch) {
  const ref = doc(db, 'users', uid);
  return runTransaction(db, async tx => {
    const user = (await tx.get(ref)).data();
    if (!user) throw new Error('Perfil indisponível');
    // Uma gravação atrasada não pode recriar o rascunho após criar ou concluir a empresa.
    if (!businessId && user.activeBusinessId) {
      const active = await tx.get(doc(db, 'businesses', user.activeBusinessId));
      if (active.exists() && active.data().ownerUid === uid) return null;
    }
    if (businessId) {
      const business = (await tx.get(doc(db, 'businesses', businessId))).data();
      if (!business || business.ownerUid !== uid || !needsInitialSetup(business, 1)) return null;
    }
    const current = readDraft(user.initialSetupDraft, businessId);
    const next = { businessId, revision: current.revision + 1, fields: { ...current.fields, ...patch } };
    tx.update(ref, { initialSetupDraft: next });
    return next;
  });
}

// Uma fila por conta e etapa. Mescla só os campos editados, inclusive quando
// o outro aparelho altera a conta durante uma gravação.
function createWriter(db: Firestore, uid: string | null, businessId: string | null) {
  let pending: Patch = {};
  let sending: Patch | null = null;
  let confirmed: Draft | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  function snapshot(failed = false) {
    return { confirmed, changes: { ...sending, ...pending }, busy: !!sending || !!Object.keys(pending).length, failed };
  }
  let state = snapshot();
  function publish(failed = false) {
    state = snapshot(failed);
    listeners.forEach(notify => notify());
  }
  async function flush() {
    clearTimeout(timer);
    if (!uid || sending || !Object.keys(pending).length) return;
    sending = pending;
    pending = {};
    publish();
    try {
      confirmed = await commit(db, uid, businessId, sending);
    } catch {
      pending = { ...sending, ...pending };
      sending = null;
      publish(true);
      return;
    }
    sending = null;
    publish();
    if (Object.keys(pending).length) void flush();
  }
  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    getSnapshot: () => state,
    edit(patch: Patch) {
      if (!uid) return;
      pending = { ...pending, ...patch };
      publish();
      clearTimeout(timer);
      timer = setTimeout(flush, 550);
    },
    flush,
  };
}

export function useSetupDraft(db: Firestore, uid: string | null, businessId: string | null, raw: unknown) {
  const writer = useMemo(() => createWriter(db, uid, businessId), [db, uid, businessId]);
  const state = useSyncExternalStore(writer.subscribe, writer.getSnapshot, writer.getSnapshot);
  useEffect(() => {
    if (!uid) return;
    const flush = () => { void writer.flush(); };
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [writer, uid]);

  const remote = readDraft(raw, businessId);
  // A transação pode terminar antes da próxima atualização do useDoc.
  const saved = state.confirmed && state.confirmed.revision > remote.revision ? state.confirmed : remote;
  return {
    fields: { ...saved.fields, ...state.changes },
    edit: writer.edit,
    retry: writer.flush,
    status: state.failed ? 'error' : state.busy ? 'saving' : saved.revision ? 'saved' : 'idle',
  } as const;
}

export type SetupDraft = ReturnType<typeof useSetupDraft>;
