import { type Firestore, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { validateSlug } from '@/lib/slug';

/**
 * Troca o link (slug) de UMA empresa de forma atômica e sem quebrar nada que já foi divulgado:
 *  - reserva o novo link (falha se outra empresa já tem; dois pedidos simultâneos não passam os dois);
 *  - o link antigo vira um redirecionamento permanente para o novo (QR Codes, link de coleta e página
 *    pública continuam funcionando) e continua reservado, então ninguém mais o pega;
 *  - businesses/{businessId}.companySlug é atualizado na mesma transação.
 * A página pública fica em businesses/{id}/pp/main (não depende do link), então não há nada a copiar.
 */
export async function changeCompanySlug(db: Firestore, uid: string, businessId: string, oldSlug: string | undefined, newSlug: string) {
  const invalid = validateSlug(newSlug);
  if (invalid) throw new Error(invalid);
  if (newSlug === oldSlug) return;

  await runTransaction(db, async (tx) => {
    const newRef = doc(db, 'slugs', newSlug);
    const newSnap = await tx.get(newRef);
    if (newSnap.exists() && newSnap.data()?.businessId !== businessId) {
      throw new Error('Este link já está sendo usado por outra empresa.');
    }
    tx.set(newRef, { userId: uid, businessId, type: 'account', createdAt: serverTimestamp() });
    if (oldSlug) tx.set(doc(db, 'slugs', oldSlug), { userId: uid, businessId, type: 'redirect', to: newSlug, createdAt: serverTimestamp() });
    tx.update(doc(db, 'businesses', businessId), { companySlug: newSlug });
  });
}
