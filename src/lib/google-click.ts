export const clickLifetime = 30 * 86400000;
export const keys = ['gclid', 'gbraid', 'wbraid'] as const;
export type Click = { kind: (typeof keys)[number]; value: string; at: number };

export function validClick(input: unknown, now = Date.now()): Click | null {
  const c = input as Click | null;
  if (
    !c ||
    !keys.includes(c.kind) ||
    typeof c.value !== 'string' ||
    !/^[a-zA-Z0-9_.~-]{1,512}$/.test(c.value) ||
    !Number.isSafeInteger(c.at) ||
    c.at > now ||
    c.at <= now - clickLifetime
  )
    return null;
  return { kind: c.kind, value: c.value, at: c.at };
}
