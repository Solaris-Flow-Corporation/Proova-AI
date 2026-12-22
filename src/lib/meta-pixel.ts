import type { User } from 'firebase/auth';

export const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
export const preference = 'proova_meta_v1';

type Pixel = ((...args: unknown[]) => void) & {
  queue: unknown[][]; loaded: boolean; version: string; callMethod?: (...args: unknown[]) => void;
};
const browser = () => window as Window & { fbq?: Pixel; _fbq?: Pixel };

export function allowed() {
  return !!pixelId && /^\d+$/.test(pixelId) && !localStorage.getItem('proova_notrack')
    && localStorage.getItem(preference) === 'yes';
}

export function pixel(event: 'PageView' | 'CompleteRegistration' | 'InitiateCheckout') {
  try {
    if (!allowed()) return;
    const w = browser();
    if (!w.fbq) {
      const q: Pixel = Object.assign(function (...args: unknown[]) {
        if (q.callMethod) q.callMethod(...args);
        else q.queue.push(args);
      }, { queue: [] as unknown[][], loaded: true, version: '2.0' });
      w.fbq = w._fbq = q;
      q('set', 'autoConfig', false, pixelId);
      q('init', pixelId);
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
    w.fbq('consent', 'grant');
    w.fbq('track', event);
  } catch { /* Marketing nunca bloqueia o fluxo. */ }
}

export function revoke() {
  browser().fbq?.('consent', 'revoke');
  for (const key of ['_fbp', '_fbc']) {
    for (const scope of ['', '; Domain=useproovaai.com.br']) {
      document.cookie = key + '=; Max-Age=0; Path=/' + scope;
    }
  }
}

export async function syncMeta(user: User | null | undefined, checkout = false) {
  if (!pixelId || !user || user.isAnonymous) return true;
  try {
    const enable = checkout && allowed();
    const cookie = (name: string) => document.cookie.split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);
    const response = await fetch('/api/meta/consent', {
      method: 'POST', keepalive: true, signal: AbortSignal.timeout(2000),
      headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify(enable ? { enable, fbp: cookie('_fbp'), fbc: cookie('_fbc') } : { enable: false }),
    });
    return response.ok;
  } catch { return false; }
}
