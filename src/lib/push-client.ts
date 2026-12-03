import { deleteToken, getToken, isSupported, onMessage } from 'firebase/messaging';
import { initializeFirebase } from '@/firebase';

/** Pede permissão, registra o service worker e devolve o token FCM deste dispositivo. Lança Error com mensagem amigável. */
export async function getPushToken(): Promise<string> {
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) throw new Error('Notificações ainda não configuradas (chave VAPID ausente).');
  if (typeof window === 'undefined' || !('Notification' in window) || !(await isSupported())) {
    throw new Error('Este navegador não suporta notificações. No iPhone, instale o app na tela inicial.');
  }
  const status = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (status !== 'granted') throw new Error('Permissão de notificação negada no navegador.');
  const { messaging } = initializeFirebase();
  if (!messaging) throw new Error('Mensageria indisponível.');
  const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Token não gerado.');
  return token;
}

const OFF_KEY = 'proova_push_off';
/** True se o usuário desligou os avisos neste aparelho (a permissão do navegador segue concedida, então guardamos o desligado). */
export function isPushOff(uid?: string | null): boolean {
  try { return !!uid && localStorage.getItem(OFF_KEY) === uid; } catch { return false; }
}
export function setPushOff(uid: string, off: boolean) {
  try { if (off) localStorage.setItem(OFF_KEY, uid); else if (localStorage.getItem(OFF_KEY) === uid) localStorage.removeItem(OFF_KEY); } catch { /* ignore */ }
}

/**
 * Desativa os avisos NESTE aparelho: devolve o token atual (para o servidor esquecê-lo) e o invalida no FCM.
 * A permissão do navegador continua concedida (só o usuário pode revogá-la), por isso o chamador guarda um "desligado" local.
 * Devolve null se não havia token.
 */
export async function revokePushToken(): Promise<string | null> {
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey || typeof window === 'undefined' || !('Notification' in window) || !(await isSupported())) return null;
  const { messaging } = initializeFirebase();
  if (!messaging) return null;
  const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' });
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: reg }).catch(() => '');
  try { await deleteToken(messaging); } catch { /* já invalidado */ }
  return token || null;
}

/**
 * Com a aba aberta e em foco o FCM NÃO chama o service worker: a mensagem cai aqui e nada aparece sozinho.
 * Escuta em primeiro plano e devolve título/corpo/link (o chamador mostra um aviso na tela).
 * Também exibe a notificação do sistema, para quem está com outra janela por cima.
 */
export async function listenForeground(cb: (m: { title: string; body: string; link: string }) => void): Promise<() => void> {
  try {
    if (typeof window === 'undefined' || !(await isSupported())) return () => {};
    const { messaging } = initializeFirebase();
    if (!messaging) return () => {};
    return onMessage(messaging, (payload) => {
      const d: any = payload.data || {};
      const title = d.title || payload.notification?.title || 'Proova AI';
      const body = d.body || payload.notification?.body || '';
      const link = d.link || '/';
      cb({ title, body, link });
      try {
        if (Notification.permission === 'granted') {
          navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js').then((reg) => reg?.showNotification(title, {
            body, icon: '/android-chrome-192x192.png', badge: '/favicon-32x32.png', tag: d.tag || undefined, data: { link },
          }));
        }
      } catch {}
    });
  } catch {
    return () => {};
  }
}
