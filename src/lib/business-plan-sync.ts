import { scheduleCompany } from '@/lib/reviews/queue';
import { adminDb } from '@/lib/firebase-admin';
import { ppPlanOf, type PPPlan } from '@/lib/pp-plans';
import { isAccessLocked } from '@/lib/trial';

/**
 * Como users/{uid} é privado, as páginas públicas não conseguem ler o plano do dono.
 * Por isso o servidor copia duas informações para o perfil público de CADA empresa do dono:
 *   ownerPlan   'free' | 'premium' | 'pro'  (src/lib/pp-plans.ts)
 *   ownerLocked true quando a conta está sem acesso (plano vencido, cancelado, sem plano)
 * Chame syncBusinessesPlan(uid) sempre que o servidor mudar plano, teste, piloto ou expiração do usuário.
 */
export type BusinessPlanFields = { ownerPlan: PPPlan; ownerLocked: boolean };

export function planFieldsFor(user: Record<string, any> | null | undefined): BusinessPlanFields {
  return { ownerPlan: ppPlanOf(user?.membershipStatus), ownerLocked: isAccessLocked(user as any) };
}

/** Nunca lança: uma falha aqui não pode derrubar o webhook de pagamento (o erro vai para o log). */
export async function syncBusinessesPlan(uid: string): Promise<void> {
  try {
    const db = adminDb();
    const [user, mine] = await Promise.all([
      db.doc(`users/${uid}`).get(),
      db.collection('businesses').where('ownerUid', '==', uid).get(),
    ]);
    if (mine.empty) return;
    const fields = planFieldsFor(user.data());
    const batch = db.batch();
    mine.docs.forEach((d) => {
      const cur = d.data();
      if (cur.ownerPlan !== fields.ownerPlan || cur.ownerLocked !== fields.ownerLocked) {
        batch.set(d.ref, fields, { merge: true });
        scheduleCompany(batch, db, d.id, {...cur, ...fields});
      }
    });
    await batch.commit();
  } catch (e) {
    console.error('[business-plan-sync]', uid, (e as Error).message);
  }
}
