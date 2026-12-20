import { GoogleAuthProvider, getRedirectResult, signInWithPopup, signInWithRedirect, type Auth, type User } from 'firebase/auth';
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
    if (email && (invitedBusiness || isNew || isAccessLocked(userData))) {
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
  const id = userData?.activeBusinessId;
  if (!id) return '/settings?aba=empresa';
  // Uma exclusão pode ter deixado a referência antiga no perfil.
  // Em caso de falha de rede, o painel já aguarda a consulta das empresas.
  try {
    const business = (await getDoc(doc(db, 'businesses', id))).data();
    if (!business || business.ownerUid !== user.uid || business.initialSetupPending) {
      return '/settings?aba=empresa';
    }
  } catch { /* useActiveBusiness confirma o destino no painel */ }
  return '/dash';
}

export type GoogleAuthResult = { user: User; isNew: boolean; userData: any };

/** Um pop-up fechado também pode significar que o navegador perdeu o retorno. */
export function isGoogleCancel(e: any): boolean {
  return e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request';
}

const pendingKey = 'proova:google-login';

export function shouldRedirectGoogle(authDomain: string | undefined, host: string, agent: string) {
  return !!authDomain && authDomain === host && /Android|iPhone|iPad|iPod/i.test(agent);
}

function markRedirect(auth: Auth) {
  if (!shouldRedirectGoogle(auth.config.authDomain, location.host, navigator.userAgent)) return false;
  try {
    sessionStorage.setItem(pendingKey, location.pathname);
    return true;
  } catch { return false; }
}

export function hasGoogleRedirect() {
  try { return sessionStorage.getItem(pendingKey) === location.pathname; }
  catch { return false; }
}

function clearRedirect() {
  try { sessionStorage.removeItem(pendingKey); } catch { /* armazenamento indisponível */ }
}

export function googleLoginMessage(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (isGoogleCancel(error) || code === 'auth/redirect-incomplete') {
    return 'O login com Google não foi concluído. Toque em continuar e escolha a conta novamente.';
  }
  if (code === 'auth/popup-blocked') return 'Permita pop-ups para este site e tente novamente.';
  if (code === 'auth/network-request-failed' || code === 'unavailable') {
    return 'Falha na conexão. Confira sua internet e tente novamente.';
  }
  return 'Não foi possível concluir o login com Google. Tente novamente.';
}

export async function continueWithGoogle(auth: Auth, db: Firestore): Promise<GoogleAuthResult> {
  const provider = new GoogleAuthProvider();
  if (markRedirect(auth)) {
    try {
      return await signInWithRedirect(auth, provider);
    } catch (err) {
      clearRedirect();
      throw err;
    }
  }
  const result = await signInWithPopup(auth, provider);
  return finishGoogleLogin(auth, db, result.user);
}

// O marcador identifica apenas o fluxo. A identidade vem do Firebase.
export async function resumeGoogleRedirect(auth: Auth, db: Firestore) {
  clearRedirect();
  const result = await getRedirectResult(auth);
  if (!result || result.providerId !== 'google.com' || result.user.uid !== auth.currentUser?.uid) {
    throw Object.assign(new Error('Google redirect incomplete'), { code: 'auth/redirect-incomplete' });
  }
  return finishGoogleLogin(auth, db, result.user);
}

async function finishGoogleLogin(auth: Auth, db: Firestore, user: User): Promise<GoogleAuthResult> {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref).catch(async error => {
    if (auth.currentUser?.uid === user.uid) await auth.signOut();
    throw error;
  });
  if (snap.exists()) return { user, isNew: false, userData: snap.data() };

  const data = {
    name: user.displayName || 'Usuário Google',
    email: user.email,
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
    if (auth.currentUser?.uid === user.uid) await auth.signOut();
    throw error;
  }
  trackEvent('signup_done');
  return { user, isNew: true, userData: data };
}
