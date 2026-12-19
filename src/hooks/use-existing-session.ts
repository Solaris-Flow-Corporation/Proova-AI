'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { chosenRoute } from '@/components/founders';

// Só uma sessão que já existia ao chegar à página precisa de redirecionamento.
// Após exibir o formulário, o próprio fluxo de login/cadastro aguarda o perfil e navega.
export function useExistingSession(user: User | null | undefined, allowInvite = false) {
  const router = useRouter();
  const resolved = useRef(false);
  useEffect(() => {
    if (user === undefined || resolved.current) return;
    resolved.current = true;
    if (!user) return;
    const invite = allowInvite && new URLSearchParams(window.location.search).get('convite');
    router.replace(invite ? '/private?business=' + encodeURIComponent(invite) : chosenRoute('/dash'));
  }, [user, allowInvite, router]);
}
