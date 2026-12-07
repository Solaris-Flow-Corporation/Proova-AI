'use client';

import { useCallback, useMemo } from 'react';
import { collection, doc, query, updateDoc, where } from 'firebase/firestore';
import { useDoc, useCollection, useFirestore, useUser } from '@/firebase';
import type { Business } from '@/lib/business';

/**
 * Empresas da conta logada e a empresa ATIVA (a que as telas do dono mostram).
 * A ativa fica em users/{uid}.activeBusinessId; sem ela (ou se foi removida), vale a primeira da lista.
 *
 *   const { business, businessId, businesses, loading, hasNoBusiness, switchBusiness, userData } = useActiveBusiness();
 *
 * `loading` só vira false quando o usuário e a lista de empresas já chegaram, então
 * `hasNoBusiness` (true = conta sem nenhuma empresa) é confiável para redirecionar ao cadastro.
 */
export function useActiveBusiness() {
  const db = useFirestore();
  const { user, loading: authLoading } = useUser();

  const userRef = useMemo(() => (db && user ? doc(db, 'users', user.uid) : null), [db, user]);
  const { data: userData, loading: userLoading } = useDoc<any>(userRef);

  const listQuery = useMemo(
    () => (db && user ? query(collection(db, 'businesses'), where('ownerUid', '==', user.uid)) : null),
    [db, user]
  );
  const { data: list, loading: listLoading } = useCollection<any>(listQuery);

  const businesses = useMemo<Business[]>(
    () => ((list as Business[] | null) || []).slice().sort((a: any, b: any) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0)),
    [list]
  );
  const business = useMemo<Business | null>(
    () => businesses.find((b) => b.id === userData?.activeBusinessId) || businesses[0] || null,
    [businesses, userData?.activeBusinessId]
  );

  const loading = authLoading || (!!user && (userLoading || listLoading));

  const switchBusiness = useCallback(
    async (id: string) => {
      if (!db || !user || !businesses.some((b) => b.id === id)) return;
      await updateDoc(doc(db, 'users', user.uid), { activeBusinessId: id });
    },
    [db, user, businesses]
  );

  return {
    user,
    userData: userData as any,
    business,
    businessId: business?.id || null,
    businesses,
    loading,
    hasNoBusiness: !loading && !!user && businesses.length === 0,
    switchBusiness,
  };
}

/** Uma empresa pelo id (membro da equipe abrindo o Inbox de outra conta, por exemplo). */
export function useBusinessById(id: string | null | undefined) {
  const db = useFirestore();
  const ref = useMemo(() => (db && id ? doc(db, 'businesses', id) : null), [db, id]);
  const { data, loading } = useDoc<any>(ref);
  return { business: (data as Business | null) || null, loading };
}
