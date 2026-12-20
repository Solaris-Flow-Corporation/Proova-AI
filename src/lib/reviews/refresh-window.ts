const HOUR = 60 * 60 * 1000;
export const MANUAL_GAP_MS = 5 * HOUR;
export const AUTO_GAP_MS = 12 * HOUR;

export function nextSearchAt(lastAt: number, mode: 'manual' | 'automatic') {
  return lastAt ? lastAt + (mode === 'manual' ? MANUAL_GAP_MS : AUTO_GAP_MS) : 0;
}

const brasilia = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function reviewDay(ms: number) {
  return brasilia.format(ms);
}
