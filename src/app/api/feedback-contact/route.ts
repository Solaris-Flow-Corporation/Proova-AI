import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { sendFeedbackAlert } from '@/lib/feedback-alert';
import { normalizeBrWhatsapp } from '@/lib/whatsapp';
import { attachFeedbackContact } from '@/lib/feedback-contact';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * O cliente que deu nota baixa deixa (opcionalmente) um contato para a clínica retornar.
 * Público de propósito (sem login). Proteções: só vale para um depoimento recém-criado (30 min),
 * de nota baixa, uma única vez, e o contato precisa ser um e-mail ou WhatsApp válido.
 */
export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad_request' }, { status: 400 }); }

  const { businessId, testimonialId, collection } = body || {};
  const raw = typeof body?.contact === 'string' ? body.contact.trim().slice(0, 120) : '';
  const ids = [businessId, testimonialId];
  if (ids.some((v) => typeof v !== 'string' || !v || v.length > 128 || v.includes('/'))) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const colName = collection === 'private_feedbacks' ? 'private_feedbacks' : 'testimonials';

  const wa = normalizeBrWhatsapp(raw);
  const contact = EMAIL_RE.test(raw) ? raw.toLowerCase() : wa ? `+${wa}` : null;
  if (!contact) return NextResponse.json({ error: 'invalid_contact' }, { status: 400 });

  try {
    const db = adminDb();
    const t = await attachFeedbackContact(db, businessId, colName, testimonialId, contact);
    if (t.error) return NextResponse.json({ error: t.error }, { status: t.status });

    // A gravação já foi confirmada. Uma falha no aviso não deve induzir o cliente a reenviar.
    try {
      const biz = (await db.doc(`businesses/${businessId}`).get()).data();
      const owner = biz?.ownerUid ? (await db.doc(`users/${biz.ownerUid}`).get()).data() : undefined;

      if (biz && owner && (biz.ownerPlan === 'premium' || biz.ownerPlan === 'pro')) {
        await sendFeedbackAlert({
          businessId,
          ownerEmail: owner.email,
          companyName: biz.companyName || '',
          clientName: t.userName || 'Cliente',
          rating: t.rating,
          clientContact: contact,
          kind: 'contact',
        });
      }
    } catch {
      console.error('[feedback-contact] Falha no alerta após salvar contato');
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[feedback-contact]', (e as Error).message);
    return NextResponse.json({ error: 'server' }, { status: 500 });
  }
}
