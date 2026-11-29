import { ai, AI_MODEL, AI_FALLBACK_MODEL } from '@/ai/genkit';
import { runWithFallback } from '@/ai/resilience';
import { CRITIC_IDS, keywordCategories } from '@/lib/critic-categories';

/**
 * Classifica o motivo de uma crítica (até 2 categorias). Nunca lança: se a IA falhar ou responder
 * algo fora do esperado, usa a classificação por palavras-chave.
 */
export async function classifyCritic(text: string, rating: number): Promise<string[]> {
  const clean = String(text || '').trim().slice(0, 1200);
  if (clean.length < 8) return keywordCategories(clean);
  try {
    const response = await runWithFallback([AI_MODEL, AI_FALLBACK_MODEL], (model) =>
      ai.generate({
        model,
        system: 'Você classifica críticas de clientes de clínicas e negócios locais. Responda SOMENTE com um array JSON de 1 a 2 ids, sem texto extra.',
        prompt: `Categorias válidas: espera (demora, atraso, fila), atendimento (equipe, recepção, educação), preco (valor, cobrança), resultado (procedimento, tratamento, resultado), ambiente (limpeza, estrutura, barulho), agenda (agendamento, comunicação, retorno), outro.\n\nNota: ${rating}/5\nCrítica: """${clean}"""\n\nResponda, por exemplo: ["espera","atendimento"]`,
      })
    );
    const m = response.text?.match(/\[[^\]]*\]/);
    const arr = m ? (JSON.parse(m[0]) as unknown[]) : [];
    const ids = arr.map((x) => String(x).toLowerCase().trim()).filter((x) => CRITIC_IDS.includes(x));
    return ids.length ? Array.from(new Set(ids)).slice(0, 2) : keywordCategories(clean);
  } catch (e) {
    console.error('[IA] classifyCritic', (e as Error).message);
    return keywordCategories(clean);
  }
}
