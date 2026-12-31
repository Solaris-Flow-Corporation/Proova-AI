export type Box = { left: number; top: number; width: number; height: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

// Coordenadas relativas à parte visível da janela, inclusive em zoom e no modo paisagem.
export function tourLayout(view: Box, target: Box | null, naturalHeight: number) {
  const margin = 12,
    gap = 12,
    pad = 7;
  const { width: w, height: h } = view;
  const width = Math.min(340, w - 2 * margin);
  const height = Math.min(naturalHeight, h - 2 * margin);
  const center = {
    left: view.left + (w - width) / 2,
    top: view.top + (h - height) / 2,
    width,
    maxHeight: h - 2 * margin,
  };
  if (!target) return { bubble: center, hole: null };
  const x = target.left - view.left,
    y = target.top - view.top;
  const l = clamp(x - pad, 3, w - 3),
    r = clamp(x + target.width + pad, 3, w - 3);
  let t = clamp(y - pad, 3, h - 3),
    b = clamp(y + target.height + pad, 3, h - 3);
  if (r <= l || b <= t) return { bubble: center, hole: null };
  let left = clamp((l + r - width) / 2, margin, w - margin - width);
  let top: number;
  let maxHeight = h - 2 * margin;
  if (h - b - gap - margin >= height) top = b + gap;
  else if (t - gap - margin >= height) top = t - gap - height;
  else if (w - r - gap - margin >= width || l - gap - margin >= width) {
    left = w - r - gap - margin >= width ? r + gap : l - gap - width;
    top = clamp((t + b - height) / 2, margin, h - margin - height);
  } else {
    // Em um painel alto, preserve a parte visível do alvo e deixe o texto rolar.
    const keep = Math.min(64, b - t);
    if (t <= h - b) {
      b = Math.min(b, Math.max(t + keep, h - margin - gap - height));
      top = b + gap;
      maxHeight = h - margin - top;
    } else {
      t = Math.max(t, Math.min(b - keep, margin + height + gap));
      maxHeight = t - gap - margin;
      top = Math.max(margin, t - gap - height);
    }
    if (maxHeight < 100) return { bubble: center, hole: null };
  }
  return {
    bubble: { left: left + view.left, top: top + view.top, width, maxHeight },
    hole: { left: l + view.left, top: t + view.top, width: r - l, height: b - t },
  };
}
