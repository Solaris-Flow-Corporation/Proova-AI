import { type Firestore, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { validateSlug } from '@/lib/slug';

/**
 * Troca o link (slug) da empresa de forma atômica e sem quebrar nada que já foi divulgado:
 *  - reserva o novo link (falha se outra empresa já tem; dois pedidos simultâneos não passam os dois);
 *  - o link antigo vira um redirecionamento permanente para o novo (QR Codes, link de coleta e página
 *    pública continuam funcionando) e continua reservado, então ninguém mais o pega;
 *  - a página pública (users/{uid}/pp/{slug}) acompanha o novo link;
 *  - users/{uid}.companySlug é atualizado na mesma transação.
 * `type` é só um rótulo do registro em `slugs` ('account' ou 'pp').
 */
export async function changeCompanySlug(
  db: Firestore, uid: string, oldSlug: string | undefined, newSlug: string, type: 'account' | 'pp',
  /** Limites do plano: a página copiada para o novo link nunca passa deles (o Firestore recusaria). */
  limits?: { selectionLimit: number; customSections: number },
) {
  const invalid = validateSlug(newSlug);
  if (invalid) throw new Error(invalid);
  if (newSlug === oldSlug) return;

  await runTransaction(db, async (tx) => {
    const newRef = doc(db, 'slugs', newSlug);
    const newSnap = await tx.get(newRef);
    if (newSnap.exists() && newSnap.data()?.userId !== uid) {
      throw new Error('Este link já está sendo usado por outra empresa.');
    }

    const oldRef = oldSlug ? doc(db, 'slugs', oldSlug) : null;
    const oldPPRef = oldSlug ? doc(db, 'users', uid, 'pp', oldSlug) : null;
    const newPPRef = doc(db, 'users', uid, 'pp', newSlug);
    const oldPP = oldPPRef ? await tx.get(oldPPRef) : null;
    const newPP = await tx.get(newPPRef);

    tx.set(newRef, { userId: uid, type, createdAt: serverTimestamp() });
    if (oldRef) tx.set(oldRef, { userId: uid, type: 'redirect', to: newSlug, createdAt: serverTimestamp() });
    if (oldPP?.exists()) {
      if (!newPP.exists()) {
        const data: Record<string, any> = { ...oldPP.data() };
        if (limits) {
          if (Array.isArray(data.selectedTestimonialIds)) data.selectedTestimonialIds = data.selectedTestimonialIds.slice(0, limits.selectionLimit);
          if (Array.isArray(data.customSections)) data.customSections = data.customSections.slice(0, limits.customSections);
        }
        tx.set(newPPRef, data);
      }
      tx.delete(oldPPRef!);
    }
    tx.update(doc(db, 'users', uid), { companySlug: newSlug });
  });
}
