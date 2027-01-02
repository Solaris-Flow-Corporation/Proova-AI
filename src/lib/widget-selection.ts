export function widgetIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && !!id.trim()))];
}

// A ordem pertence ao mural. A aprovação pertence à empresa e pode mudar a qualquer momento.
export function widgetSelection<T extends { id: string; status?: unknown }>(ids: unknown, rows: T[]): T[] {
  const approved = new Map(rows.filter(row => row.status === 'approved').map(row => [row.id, row]));
  return widgetIds(ids).flatMap(id => {
    const row = approved.get(id);
    return row ? [row] : [];
  });
}
