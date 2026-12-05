/** Contraste de cores (WCAG) para a página pública: a cor do tema nunca pode sumir no fundo claro/escuro. */

function parse(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (c: [number, number, number]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

function luminance([r, g, b]: [number, number, number]) {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: [number, number, number], b: [number, number, number]) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Aproxima `color` do preto/branco até atingir o contraste mínimo contra `bg` (mantém a cor se já passa). */
export function ensureContrast(color: string, bg: '#ffffff' | '#000000', min = 3): string {
  const c = parse(color);
  if (!c) return color;
  const b = parse(bg)!;
  const target: [number, number, number] = bg === '#ffffff' ? [0, 0, 0] : [255, 255, 255];
  let cur = c;
  for (let i = 0; i <= 20 && contrast(cur, b) < min; i++) {
    const t = (i + 1) / 20;
    cur = [c[0] + (target[0] - c[0]) * t, c[1] + (target[1] - c[1]) * t, c[2] + (target[2] - c[2]) * t];
  }
  return toHex(cur);
}

/** Texto preto ou branco, o que ler melhor sobre `bg`. */
export function textOn(bg: string): '#111111' | '#ffffff' {
  const c = parse(bg);
  if (!c) return '#ffffff';
  return contrast(c, [255, 255, 255]) >= contrast(c, [0, 0, 0]) ? '#ffffff' : '#111111';
}

/** Variáveis CSS com a cor adaptada ao modo claro e ao escuro (classe .pp-acc usa as duas). */
export function accentVars(color: string): Record<string, string> {
  return { ['--acc-l' as string]: ensureContrast(color, '#ffffff'), ['--acc-d' as string]: ensureContrast(color, '#000000') };
}
