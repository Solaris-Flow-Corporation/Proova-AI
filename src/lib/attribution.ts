// A primeira origem identificável antes do cadastro vence. Após o cadastro vale a conta.
const KEY = 'proova_attr_v1';
const MARKETING_PATHS = ['/', '/pricing', '/signup', '/login'];
const WINDOW_MS = 30 * 86400000;

export type Attribution = {
  source: string;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  landing: string;
  firstSeenAt: string;
};

function clean(value: unknown) {
  if (typeof value !== 'string') return null;
  const s = value.trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 40);
  return /[a-z0-9]/.test(s) ? s : null;
}

function source(value: unknown) {
  const key = clean(value);
  if (key === 'ig' || key === 'instagram.com' || key === 'l.instagram.com') return 'instagram';
  if (key === 'wa' || key === 'wa.me') return 'whatsapp';
  if (key === 'fb') return 'facebook';
  if (key === 'direct') return 'direto';
  return key;
}

// Só copia campos de campanha. Nunca repassa a URL completa nem dados do perfil.
export function campaignFields(input: unknown) {
  if (!input || typeof input !== 'object') return null;
  const a = input as Record<string, unknown>;
  const channel = source(a.source);
  if (!channel) return null;
  return {
    source: channel, medium: clean(a.medium), campaign: clean(a.campaign),
    content: clean(a.content), term: clean(a.term),
  };
}

const CHANNELS: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(facebook\.com|fb\.com)$/, 'facebook'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)(google\.[a-z.]+|bing\.com)$/, 'busca'],
];

function referral() {
  try {
    const host = new URL(document.referrer).hostname;
    if (host === window.location.hostname || /(^|\.)(useproovaai\.com\.br|cakto\.com\.br|firebaseapp\.com|accounts\.google\.com)$/.test(host)) return null;
    return CHANNELS.find(([pattern]) => pattern.test(host))?.[1] || clean(host.replace(/^www\./, ''));
  } catch { return null; }
}

let memory: Attribution | null = null;
function read(): Attribution | null {
  let stored = memory;
  try { stored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* memória da aba */ }
  if (!stored) return null;
  const age = Date.now() - Date.parse(stored.firstSeenAt);
  const fields = campaignFields(stored);
  if (!fields || !(age >= 0 && age < WINDOW_MS) || !MARKETING_PATHS.includes(stored.landing)) {
    memory = null;
    try { localStorage.removeItem(KEY); } catch { /* indisponível */ }
    return null;
  }
  return { ...fields, firstSeenAt: stored.firstSeenAt, landing: stored.landing };
}

export function getAttribution(): Attribution | null {
  if (typeof window === 'undefined') return null;
  const previous = read();
  const landing = window.location.pathname.replace(/\/$/, '') || '/';
  if (!MARKETING_PATHS.includes(landing) || (previous && previous.source !== 'direto')) return previous;
  const params = new URLSearchParams(window.location.search);
  const channel = source(params.get('utm_source')) || referral() ||
    (params.has('igsh') || params.has('igshid') || /\bInstagram\b/i.test(window.navigator?.userAgent || '') ? 'instagram' : 'direto');
  if (previous && channel === 'direto') return previous;
  const attr: Attribution = {
    source: channel, medium: clean(params.get('utm_medium')), campaign: clean(params.get('utm_campaign')),
    content: clean(params.get('utm_content')), term: clean(params.get('utm_term')),
    landing, firstSeenAt: new Date().toISOString(),
  };
  memory = attr;
  try { localStorage.setItem(KEY, JSON.stringify(attr)); } catch { /* continua na mesma aba */ }
  return attr;
}

function taggedLink(link: string, input: unknown) {
  const fields = campaignFields(input);
  if (!fields || fields.source === 'direto') return link;
  const url = new URL(link);
  for (const [key, value] of Object.entries(fields)) {
    if (value) url.searchParams.set('utm_' + key, value);
    else url.searchParams.delete('utm_' + key);
  }
  return url.toString();
}

export function checkoutUrl(link: string, input: unknown) {
  return new URL(link).origin === 'https://pay.cakto.com.br' ? taggedLink(link, input) : link;
}

// Quando o login Google exige o navegador externo, a nova aba pode não ter
// acesso ao armazenamento do Instagram. Preserve o plano e a campanha.
export function browserHandoff() {
  const current = new URL(window.location.href);
  const dest = new URL(MARKETING_PATHS.includes(current.pathname) ? current.pathname : '/', current.origin);
  const plan = current.searchParams.get('plan');
  if (plan && ['starter', 'gold', 'pro', 'enterprise'].includes(plan)) dest.searchParams.set('plan', plan);
  return taggedLink(dest.href, getAttribution());
}

// Nem toda cobrança tem uma conta no momento do pagamento. UTMs da Cakto são
// apenas metadados de relatório, nunca identificadores de usuário ou de plano.
export function paymentOrigin(account: unknown, data: Record<string, unknown>) {
  const signup = campaignFields(account);
  if (signup) return signup;
  let query = new URLSearchParams();
  try { query = new URL(String(data.checkoutUrl)).searchParams; } catch { /* sem URL */ }
  for (const candidate of [data, data.utm, data.utm_params, data.tracking, Object.fromEntries(query)]) {
    if (!candidate || typeof candidate !== 'object') continue;
    const params = candidate as Record<string, unknown>;
    const fields = campaignFields({
      source: params.utm_source, medium: params.utm_medium, campaign: params.utm_campaign,
      content: params.utm_content, term: params.utm_term,
    });
    if (fields) return fields;
  }
  return null;
}
