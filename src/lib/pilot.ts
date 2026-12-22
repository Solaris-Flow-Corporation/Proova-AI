import { getAttribution } from './attribution';
import { signInAnonymously, linkWithPopup, signInWithCredential, GoogleAuthProvider, type Auth } from 'firebase/auth';

/** Cria a conta anônima e começa o piloto de 5 minutos no servidor. Lança Error com mensagem amigável. */
export async function startPilot(auth: Auth, businessType = 'clinica'): Promise<void> {
  let cred;
  try {
    cred = await signInAnonymously(auth);
  } catch (e: any) {
    if (e?.code === 'auth/admin-restricted-operation' || e?.code === 'auth/operation-not-allowed') {
      throw new Error('O piloto ainda não está disponível. Tente criar sua conta.');
    }
    throw new Error('Não foi possível iniciar o piloto agora. Tente novamente.');
  }
  const token = await cred.user.getIdToken();
  const r = await fetch('/api/pilot/start', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ businessType, attribution: getAttribution() }) });
  if (!r.ok) {
    await auth.signOut().catch(() => {});
    throw new Error(r.status === 429 ? 'Muitas demos iniciadas a partir desta rede hoje. Crie sua conta para continuar.' : 'Não foi possível iniciar o piloto agora. Tente novamente.');
  }
}

/**
 * Transforma a conta anônima em conta Google (mesmo uid: o piloto continua sendo a mesma conta) e avisa o servidor.
 * Se o Google escolhido já tem conta no Proova, entra nela (o piloto anônimo é descartado) e devolve existing = true.
 */
export async function upgradePilotWithGoogle(auth: Auth): Promise<{ existing: boolean }> {
  const current = auth.currentUser;
  if (!current) throw new Error('Sessão expirada.');
  const provider = new GoogleAuthProvider();
  let existing = false;
  try {
    await linkWithPopup(current, provider);
  } catch (e: any) {
    if (e?.code === 'auth/credential-already-in-use') {
      const credential = GoogleAuthProvider.credentialFromError(e);
      if (!credential) throw e;
      await signInWithCredential(auth, credential);
      existing = true;
    } else {
      throw e;
    }
  }
  if (!existing) {
    // O token antigo ainda diz "anônimo": renova para o servidor ver o Google vinculado.
    const token = await auth.currentUser!.getIdToken(true);
    const r = await fetch('/api/pilot/convert', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error('Não foi possível concluir a conta. Tente novamente.');
  }
  return { existing };
}
