import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export type InboxAction = 'resolve' | 'reopen' | 'archive' | 'recount';
type Actor = { uid: string; verifiedEmail?: string; name?: string };

// Recalcula no servidor, inclusive para empresas cujo contador antigo foi truncado.
export async function updateInbox(
  db: Firestore,
  actor: Actor,
  businessId: string,
  action: InboxAction,
  id?: string,
) {
  const valid = (v: unknown) => typeof v === 'string' && !!v && !v.includes('/');
  if (
    !valid(businessId) ||
    !['resolve', 'reopen', 'archive', 'recount'].includes(action) ||
    (action !== 'recount' && !valid(id))
  )
    throw new Error('Dados inválidos');
  const company = db.collection('businesses').doc(businessId);
  const feedbacks = company.collection('private_feedbacks');
  return db.runTransaction(async (tx) => {
    const biz = await tx.get(company);
    if (!biz.exists) throw new Error('Empresa indisponível');
    if (biz.get('ownerUid') !== actor.uid) {
      const email = actor.verifiedEmail?.toLowerCase();
      if (
        action === 'archive' ||
        action === 'recount' ||
        !email ||
        !valid(email) ||
        !(await tx.get(company.collection('members').doc(email))).exists
      )
        throw new Error('Acesso negado');
    }
    const item = action === 'recount' ? null : await tx.get(feedbacks.doc(id!));
    if (item && (!item.exists || item.get('archived') === true)) throw new Error('Feedback indisponível');
    const open = feedbacks.where('status', '==', 'new');
    const total = (await tx.get(open.count())).data().count;
    const archived = (await tx.get(open.where('archived', '==', true).count())).data().count;
    let count = total - archived;
    if (item) {
      const wasOpen = item.get('status') === 'new';
      if (action === 'archive') {
        tx.update(item.ref, { archived: true, archivedAt: FieldValue.serverTimestamp() });
        if (wasOpen) count--;
      } else if (action === 'resolve' && wasOpen) {
        tx.update(item.ref, {
          status: 'resolved',
          resolvedAt: FieldValue.serverTimestamp(),
          resolvedBy: String(item.get('assignee') || actor.name || '').slice(0, 60) || null,
        });
        count--;
      } else if (action === 'reopen' && !wasOpen) {
        tx.update(item.ref, { status: 'new', resolvedAt: null, resolvedBy: null });
        count++;
      }
    }
    if (biz.get('inboxNewCount') !== count) tx.update(company, { inboxNewCount: count });
    return count;
  });
}
