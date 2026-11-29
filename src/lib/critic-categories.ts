/** Motivos de crítica usados no Inbox. A IA classifica no envio; sem IA (ou em críticas antigas) vale a busca por palavras. */
export const CRITIC_CATEGORIES = [
  { id: 'espera', label: 'Espera / atraso', re: /esper|demor|atras|fila|\bhoras?\b|minutos?/i },
  { id: 'atendimento', label: 'Atendimento', re: /atend|grosse|rude|ignor|mal.?tratad|descaso|educa[çc]|recep[çc]|desrespeit/i },
  { id: 'preco', label: 'Preço / cobrança', re: /pre[çc]o|caro|cobr|valor|pagament|reembols|taxa/i },
  { id: 'resultado', label: 'Resultado / procedimento', re: /resultado|\bdor\b|n[ãa]o funcion|procedimento|tratamento|piorou|machuc|sequela|diagn[óo]st/i },
  { id: 'ambiente', label: 'Ambiente / higiene', re: /sujo|limp|higien|ambiente|barulh|estrutura|ar.?condicionado|estacionament|banheiro/i },
  { id: 'agenda', label: 'Agendamento / comunicação', re: /agend|remarc|cancel|whatsapp|telefone|retorno|resposta|confirma[çc]/i },
  { id: 'outro', label: 'Outro' },
] as const;

export type CriticCategoryId = (typeof CRITIC_CATEGORIES)[number]['id'];
export const CRITIC_IDS: string[] = CRITIC_CATEGORIES.map((c) => c.id);

export function categoryLabel(id: string): string {
  return CRITIC_CATEGORIES.find((c) => c.id === id)?.label || 'Outro';
}

/** Classificação simples por palavras-chave (até 2 motivos). */
export function keywordCategories(text: string | null | undefined): string[] {
  const t = String(text || '');
  const hits = CRITIC_CATEGORIES.filter((c) => 're' in c && c.re.test(t)).map((c) => c.id as string);
  return hits.length ? hits.slice(0, 2) : t.trim() ? ['outro'] : [];
}

/** Motivos de uma crítica: os gravados pela IA ou, na falta, os das palavras-chave. */
export function categoriesOf(f: any): string[] {
  const saved = Array.isArray(f?.categories) ? f.categories.filter((c: any) => CRITIC_IDS.includes(c)) : [];
  return saved.length ? saved : keywordCategories(f?.text);
}
