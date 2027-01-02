import type { User } from 'firebase/auth';
import { MARKETING_PATHS } from './attribution';
import { keys, validClick } from './google-click';

const target = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim() ?? '';
export const adsEnabled = /^AW-\d+$/.test(target);
export const adsPreference = 'proova_google_ads_v1';
const storageKey = 'proova_google_click_v1';
const labels: Record<string, string | undefined> = {
  landing_view: process.env.NEXT_PUBLIC_GOOGLE_ADS_VISIT_LABEL,
  qr_view: process.env.NEXT_PUBLIC_GOOGLE_ADS_VISIT_LABEL,
  qr_generate: process.env.NEXT_PUBLIC_GOOGLE_ADS_QR_GENERATE_LABEL,
  qr_download: process.env.NEXT_PUBLIC_GOOGLE_ADS_QR_DOWNLOAD_LABEL,
  signup_done: process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL,
  checkout_click: process.env.NEXT_PUBLIC_GOOGLE_ADS_CHECKOUT_LABEL,
};
const denied = {
  ad_storage: 'denied',
  analytics_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};
let live = false;
let initialized = false;
let granted = false;
let lastVisit = '';
function gtag(..._args: unknown[]) {
  const w = window as Window & { dataLayer?: unknown[] };
  (w.dataLayer ??= []).push(arguments);
}

function allowed() {
  return (
    adsEnabled && localStorage.getItem(adsPreference) === 'yes' && !localStorage.getItem('proova_notrack')
  );
}

function capture() {
  const params = new URLSearchParams(window.location.search);
  for (const kind of keys) {
    const click = validClick({ kind, value: params.get(kind), at: Date.now() });
    if (click) {
      const prev = readClick();
      if (prev?.kind !== kind || prev.value !== click.value)
        localStorage.setItem(storageKey, JSON.stringify(click));
      break;
    }
  }
}

function readClick() {
  const click = validClick(JSON.parse(localStorage.getItem(storageKey) || 'null'));
  if (!click) localStorage.removeItem(storageKey);
  return click;
}

export function googleEvent(event: string) {
  try {
    if (!allowed() || !Object.hasOwn(labels, event)) return;
    const label = labels[event]?.trim();
    if (!granted || !label || !/^[\w-]+$/.test(label)) return;
    gtag('event', 'conversion', { send_to: target + '/' + label });
  } catch {
    /* A ausência de armazenamento não impede a navegação. */
  }
}

export function googlePage(path: string, enabled = live) {
  live = enabled;
  try {
    if (!adsEnabled) return;
    if (!MARKETING_PATHS.includes(path)) {
      lastVisit = '';
      return;
    }
    if (!allowed()) return;
    capture();
    if (!live) return;
    if (!initialized) {
      gtag('consent', 'default', denied);
      gtag('js', new Date());
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + target;
      document.head.appendChild(script);
      initialized = true;
    }
    if (!granted) {
      gtag('consent', 'update', { ...denied, ad_storage: 'granted', ad_user_data: 'granted' });
      gtag('config', target, { send_page_view: false, allow_ad_personalization_signals: false });
      granted = true;
    }
    if (lastVisit === path) return;
    lastVisit = path;
    gtag('event', 'page_view', { send_to: target, page_location: window.location.origin + path });
    if (path === '/' || path === '/gerador-qr-code-google') googleEvent('landing_view');
  } catch {
    /* A tag é opcional. */
  }
}

export function chooseGoogle(yes: boolean) {
  if (!yes) {
    if (initialized) gtag('consent', 'update', denied);
    granted = false;
    lastVisit = '';
    localStorage.removeItem(storageKey);
    for (const pair of document.cookie.split('; ')) {
      const key = pair.split('=')[0];
      if (/^_gcl_[\w-]+$/.test(key))
        for (const scope of ['', '; Domain=useproovaai.com.br'])
          document.cookie = key + '=; Max-Age=0; Path=/' + scope;
    }
  }
  localStorage.setItem(adsPreference, yes ? 'yes' : 'no');
  if (yes) googlePage(window.location.pathname);
}

export async function syncGoogle(user: User | null | undefined, checkout = false) {
  if (!adsEnabled || !user || user.isAnonymous) return true;
  try {
    const click = checkout && allowed() ? readClick() : null;
    const response = await fetch('/api/google-ads/consent', {
      method: 'POST',
      keepalive: true,
      signal: AbortSignal.timeout(2000),
      headers: { Authorization: 'Bearer ' + (await user.getIdToken()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ click }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
