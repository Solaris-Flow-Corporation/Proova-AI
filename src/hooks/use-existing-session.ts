'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { chosenRoute } from '@/components/founders';
import { useAuth, useFirestore } from '@/firebase';
import { googleLoginMessage, hasGoogleRedirect, postLoginPath, resumeGoogleRedirect, type GoogleAuthResult } from '@/lib/google-auth';
import { toast } from '@/hooks/use-toast';

export async function googleDestination(db: Firestore, result: GoogleAuthResult, allowInvite = false) {
  const invite = allowInvite ? new URLSearchParams(window.location.search).get('convite') : null;
  const next = await postLoginPath(db, result.user, result.isNew, result.userData, invite);
  // Uma escolha antiga de plano não deve tirar um assinante da configuração.
  return next === '/pricing' ? chosenRoute(next) : next;
}

export function useExistingSession(user: User | null | undefined, allowInvite = false) {
  const router = useRouter();
  const auth = useAuth();
  const db = useFirestore();
  const resolved = useRef(false);

  useEffect(() => {
    // Voltar pelo histórico pode restaurar o botão ainda em estado de espera.
    function restore(event: PageTransitionEvent) {
      if (event.persisted && hasGoogleRedirect()) window.location.reload();
    }
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  useEffect(() => {
    if (user === undefined || resolved.current) return;
    resolved.current = true;
    // O retorno do Google pode chegar já autenticado. Conclua primeiro o
    // perfil da conta, inclusive no primeiro cadastro, antes de navegar.
    if (hasGoogleRedirect()) {
      void (async () => {
        try {
          const result = await resumeGoogleRedirect(auth, db);
          const next = await googleDestination(db, result, allowInvite);
          if (auth.currentUser?.uid === result.user.uid) router.replace(next);
        } catch (error) {
          if (auth.currentUser) {
            router.replace('/dash');
            return;
          }
          toast({ title: 'Entrar com Google', description: googleLoginMessage(error) });
        }
      })();
      return;
    }
    // Após exibir o formulário, o login por pop-up ou senha cuida da navegação.
    if (!user) return;
    const invite = allowInvite && new URLSearchParams(window.location.search).get('convite');
    router.replace(invite ? '/private?business=' + encodeURIComponent(invite) : chosenRoute('/dash'));
  }, [user, allowInvite, router, auth, db]);
}
