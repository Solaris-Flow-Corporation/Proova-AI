import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { activeTickets } from './support-ticket';
import { ppPlanOf } from './pp-plans';

export async function openSupportTicket(db: Firestore, uid: string, reason?: string) {
  const user = db.collection('users').doc(uid);
  const tickets = db.collection('support_tickets');
  const ref = tickets.doc();
  // Serializa pedidos simultâneos da mesma conta mesmo quando a consulta inicial está vazia.
  const lock = user.collection('support_state').doc('current');
  return db.runTransaction(async (tx) => {
    const current = await tx.get(lock);
    const profile = (await tx.get(user)).data();
    if (!profile) throw new Error('Conta indisponível');
    const list = await tx.get(tickets.where('userId', '==', uid));
    const existing = activeTickets(list.docs.map((d) => ({ ...d.data(), id: d.id })))[0];
    if (existing) return { id: existing.id, created: false };
    const plan = ppPlanOf(profile.membershipStatus);
    const queue = plan === 'pro' ? 'Você está na **fila prioritária**.' : 'Você está na fila de atendimento.';
    tx.set(current.ref, { ticketId: ref.id });
    tx.create(ref, {
      userId: uid,
      userName: profile.name || 'Usuário Proova',
      membershipStatus: profile.membershipStatus || 'base',
      createdAt: FieldValue.serverTimestamp(),
      status: 'open',
      isSupportInChat: false,
      isUserTyping: false,
      isSupportTyping: false,
      ...(typeof reason === 'string' && reason ? { aiReason: reason.slice(0, 300) } : {}),
    });
    tx.create(user.collection('support_messages').doc(), {
      text: `Seu chamado foi aberto. 🎟️\nProtocolo: **${ref.id}**\n\n${queue}`,
      sender: 'support',
      createdAt: FieldValue.serverTimestamp(),
    });
    return { id: ref.id, created: true };
  });
}
