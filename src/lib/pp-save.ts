import { sanitizeHtml, safeUrl } from '@/lib/safe-html';
import type { PPCaps } from '@/lib/pp-plans';

/* ---------- Mídia da identidade (logo/GIF/vídeo) ---------- */

const MB = 1024 * 1024;
export const LOGO_MAX_VIDEO_SECONDS = 15;
const LIMITS = { video: 15 * MB, gif: 8 * MB, image: 12 * MB } as const;
const TYPES: Record<string, { kind: keyof typeof LIMITS; ext: string }> = {
  'image/jpeg': { kind: 'image', ext: 'jpg' },
  'image/png': { kind: 'image', ext: 'png' },
  'image/webp': { kind: 'image', ext: 'webp' },
  'image/gif': { kind: 'gif', ext: 'gif' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'video/webm': { kind: 'video', ext: 'webm' },
  'video/quicktime': { kind: 'video', ext: 'mov' },
};

/** Tipo e tamanho aceitos. O nome do arquivo do usuário nunca vai para o Storage (só a extensão do tipo). */
export function validateLogoFile(file: { type: string; size: number }): { ok: true; kind: 'video' | 'gif' | 'image'; ext: string } | { ok: false; error: string } {
  const t = TYPES[file.type];
  if (!t) return { ok: false, error: 'Formato não aceito. Use JPG, PNG, WebP, GIF, MP4 ou WebM.' };
  if (file.size > LIMITS[t.kind]) {
    return { ok: false, error: `Arquivo muito grande. O limite é ${LIMITS[t.kind] / MB} MB para ${t.kind === 'video' ? 'vídeo' : t.kind === 'gif' ? 'GIF' : 'imagem'}.` };
  }
  return { ok: true, kind: t.kind, ext: t.ext };
}

/** Duração do vídeo em segundos (null se o navegador não conseguir ler). */
export function readVideoDuration(file: File): Promise<number | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = (d: number | null) => { URL.revokeObjectURL(url); resolve(d); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    v.src = url;
  });
}

/** O arquivo é uma mídia da página pública deste usuário no nosso Storage? (só esses podem ser apagados) */
export function isOwnPPMedia(url: string, uid: string, businessId: string): boolean {
  try { return /^https:\/\/firebasestorage\.googleapis\.com\//.test(url) && decodeURIComponent(url).includes(`/users/${uid}/b/${businessId}/pp/`); } catch { return false; }
}

/* ---------- Dados da página: limites do plano e limpeza ---------- */

type Section = { id: string; title?: string; subtitle?: string; content?: string; buttonText?: string; buttonUrl?: string; variant?: string };

export type PPFormInput = {
  selectedIds: string[];
  heroTitle: string; heroSubtitle: string; testimonialsTitle: string; footerText: string;
  externalSiteUrl: string; externalSiteButtonText: string;
  customSections: Section[];
};

const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);

/** Endereço http(s)/mailto/tel válido, ou '' se vazio. Lança erro se foi preenchido com algo inválido. */
function cleanUrl(v: string, label: string): string {
  const raw = (v || '').trim();
  if (!raw) return '';
  const u = safeUrl(raw);
  if (u === '#' || u.length > 500) throw new Error(`${label} inválido. Use um endereço como https://www.seusite.com.br`);
  return u;
}

/**
 * Prepara o que vai para o Firestore: aplica os limites do plano, descarta depoimentos que já não existem
 * ou não estão mais aprovados, e limpa o HTML dos textos formatados e os endereços. As mesmas regras são
 * conferidas no firestore.rules; aqui o usuário recebe uma mensagem clara em vez de "permissão negada".
 */
export function buildPPPayload(input: PPFormInput, caps: PPCaps, approvedIds: Set<string>) {
  if (input.customSections.length > caps.customSections) {
    const extra = input.customSections.length - caps.customSections;
    throw new Error(caps.customSections === 0
      ? 'Seu plano não inclui seções personalizadas. Remova-as para salvar ou faça upgrade.'
      : `Seu plano permite até ${caps.customSections} seções personalizadas. Remova ${extra} para salvar.`);
  }
  const unique = Array.from(new Set(input.selectedIds)).filter(id => approvedIds.has(id));
  return {
    selectedTestimonialIds: unique.slice(0, caps.selectionLimit),
    heroTitle: sanitizeHtml(input.heroTitle),
    heroSubtitle: sanitizeHtml(input.heroSubtitle),
    testimonialsTitle: clip(input.testimonialsTitle, 120),
    footerText: clip(input.footerText, 200),
    externalSiteUrl: cleanUrl(input.externalSiteUrl, 'Endereço do site'),
    externalSiteButtonText: clip(input.externalSiteButtonText, 60),
    customSections: input.customSections.map(s => ({
      id: clip(s.id, 64),
      title: clip(s.title, 120),
      subtitle: sanitizeHtml(s.subtitle),
      content: clip(s.content, 2000),
      buttonText: clip(s.buttonText, 60),
      buttonUrl: cleanUrl(s.buttonUrl || '', `Endereço do botão "${clip(s.title, 30) || 'seção'}"`),
      variant: ['light', 'dark', 'accent'].includes(String(s.variant)) ? s.variant : 'light',
    })),
  };
}
