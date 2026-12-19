import { GoogleAuthProvider, signInWithPopup, type Auth, type User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collectionGroup, query, where, getDocs, limit, type Firestore } from 'firebase/firestore';
import { isAccessLocked } from '@/lib/trial';
import { getAttribution } from '@/lib/attribution';
import { trackEvent } from '@/lib/track';

/**
 * Navegadores embutidos (Instagram, TikTok, Facebook...) não deixam o Google abrir o login:
 * o popup falha com "disallowed_useragent". Nesse caso a pessoa precisa abrir o site no Chrome/Safari.
 */
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Bytedance|Snapchat|MicroMessenger|Line\//i.test(navigator.userAgent);
}

/** Para onde ir depois do login: painel (plano ativo), Inbox da equipe (convidado), cadastro da empresa ou planos. */
export async function postLoginPath(db: Firestore, user: User, isNew: boolean, userData: any, invitedBusiness?: string | null): Promise<string> {
  // Convidado da equipe (link do e-mail traz ?convite=ID_DA_EMPRESA): vai direto ao Inbox, mesmo sem plano próprio.
  try {
    const email = (user.email || '').toLowerCase();
    if (email) {
      const snap = await getDocs(query(collectionGroup(db, 'members'), where('email', '==', email), limit(20)));
      const ids = snap.docs.map((d) => d.ref.parent.parent?.id).filter(Boolean) as string[];
      if (ids.length) {
        if (invitedBusiness && ids.includes(invitedBusiness)) return `/private?business=${invitedBusiness}`;
        if (isNew || isAccessLocked(userData)) return `/private?business=${ids[0]}`;
      }
    }
  } catch { /* sem acesso de equipe */ }
  if (isNew || isAccessLocked(userData)) return '/pricing';
  // Cadastro pelo Google não cria empresa: a pessoa cadastra em Configurações > Empresa.
  return userData?.activeBusinessId ? '/dash' : '/settings?aba=empresa';
}

export type GoogleAuthResult = { user: User; isNew: boolean; userData: any };

/** Erros que significam "a pessoa desistiu": não mostram mensagem de falha. */
export function isGoogleCancel(e: any): boolean {
  return e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request';
}

/**
 * Um único caminho para entrar OU criar conta com o Google (landing, /login e /signup).
 * A empresa NÃO é criada aqui: a pessoa cadastra em Configurações > Empresa. Conta nova nasce com membershipStatus 'base' (as regras do Firestore exigem) = sem plano:
 * o painel só abre depois da assinatura. Não pede permissões extras do Google (a conexão
 * com a ficha da empresa continua em Configurações), para o login ser de 1 toque.
 */
export async function continueWithGoogle(auth: Auth, db: Firestore): Promise<GoogleAuthResult> {
  const result = await signInWithPopup(auth, new GoogleAuthProvider());
  const ref = doc(db, 'users', result.user.uid);
  const snap = await getDoc(ref).catch(async error => {
    await auth.signOut();
    throw error;
  });
  if (snap.exists()) return { user: result.user, isNew: false, userData: snap.data() };

  const data = {
    name: result.user.displayName || 'Usuário Google',
    email: result.user.email,
    isAdmin: false,
    membershipStatus: 'base',
    createdAt: serverTimestamp(),
    termsAccepted: true,
    termsAcceptedAt: serverTimestamp(),
    attribution: getAttribution(),
  };
  try {
    await setDoc(ref, data);
  } catch (error) {
    await auth.signOut();
    throw error;
  }
  trackEvent('signup_done');
  return { user: result.user, isNew: true, userData: data };
}
