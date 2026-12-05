/**
 * Utilitários do identificador ("slug") do nome comercial da empresa.
 * Sem dependências externas, para poderem ser testados isoladamente.
 */

/**
 * Converte o nome comercial no slug usado como identificador único da empresa.
 * É a MESMA regra que o cadastro sempre usou: a verificação antecipada de nome
 * e a criação da conta precisam chegar sempre ao mesmo resultado.
 */
export function slugifyCompany(name: string): string {
  return name.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Procura uma variação livre do nome ("Nome 2", "Nome 3"...) quando o nome já está em uso.
 * `isTaken` recebe o slug e diz se ele já existe. Retorna o nome sugerido ou null.
 */
export async function findAvailableVariation(
  baseName: string,
  isTaken: (slug: string) => Promise<boolean>,
  maxNumber = 6
): Promise<string | null> {
  const options: string[] = [];
  for (let n = 2; n <= maxNumber; n++) options.push(`${baseName.trim()} ${n}`);

  const taken = await Promise.all(options.map((option) => isTaken(slugifyCompany(option))));
  const index = taken.findIndex((isUsed) => !isUsed);
  return index >= 0 ? options[index] : null;
}

/** Nomes que já são rotas do app (ou confundiriam o visitante). Ninguém pode usá-los como link. */
export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'c', 'dash', 'dashboard', 'forgot-password', 'login', 'logout', 'manual', 'metrics',
  'partners', 'pp', 'ppeditor', 'pricing', 'privacy', 'private', 'proova', 'proovaai', 'proova-ai', 'settings',
  'signup', 'social-cards', 'support', 'terms', 'widget', 'widgetconfig', 'widgetpublic', 'widgets', 'www',
  'suporte', 'contato', 'sobre', 'blog', 'docs', 'help', 'ajuda', 'teste', 'test', 'null', 'undefined',
]);

export const SLUG_MIN = 3;
export const SLUG_MAX = 40;

/** Limpa o que a pessoa digita no campo de link: minúsculas, sem acento, espaço vira hífen, só a-z 0-9 e "-". */
export function normalizeSlugInput(value: string): string {
  return value
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, SLUG_MAX);
}

/** Mensagem de erro (em português) se o link não pode ser usado; null se está válido. */
export function validateSlug(slug: string): string | null {
  if (slug.length < SLUG_MIN) return `O link precisa ter pelo menos ${SLUG_MIN} caracteres.`;
  if (slug.length > SLUG_MAX) return `O link pode ter no máximo ${SLUG_MAX} caracteres.`;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Use só letras minúsculas, números e hífen (sem começar ou terminar com hífen).';
  if (RESERVED_SLUGS.has(slug)) return 'Este nome é reservado pelo sistema. Escolha outro.';
  return null;
}
