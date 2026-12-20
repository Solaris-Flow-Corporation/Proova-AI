import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { maxBusinessesFor, BUSINESS_TYPES } from '@/lib/business';
import { normalizeSlugInput, validateSlug } from '@/lib/slug';
import { planFieldsFor } from '@/lib/business-plan-sync';

export const runtime = 'nodejs';

/**
 * Cria uma empresa da conta logada. É aqui (e não no navegador) que o limite do plano é aplicado
 * e que o link (slug) é reservado, tudo na mesma transação: duas empresas nunca ficam com o mesmo link.
 */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(token)).uid; } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }

  const body = await req.json().catch(() => null);
  const name = String(body?.companyName || '').trim();
  const businessType = String(body?.businessType || '');
  const slug = normalizeSlugInput(String(body?.companySlug || ''));
  const clip = (v: unknown, n: number) => String(v || '').trim().slice(0, n);
  if (name.length < 2 || name.length > 80 || !BUSINESS_TYPES.some((t) => t.value === businessType)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const invalid = validateSlug(slug);
  if (invalid) return NextResponse.json({ error: 'invalid_slug', message: invalid }, { status: 400 });

  const db = adminDb();
  const userRef = db.doc(`users/${uid}`);
  const bizRef = db.collection('businesses').doc();
  const slugRef = db.doc(`slugs/${slug}`);

  try {
    await db.runTransaction(async (tx) => {
      const user = (await tx.get(userRef)).data();
      if (!user) throw Object.assign(new Error('unauthorized'), { code: 'unauthorized' });
      const max = maxBusinessesFor(user.membershipStatus);
      const mine = await tx.get(db.collection('businesses').where('ownerUid', '==', uid).limit(max + 1));
      if (mine.size >= max) throw Object.assign(new Error('limit'), { code: 'limit', max });
      if ((await tx.get(slugRef)).exists) throw Object.assign(new Error('slug_taken'), { code: 'slug_taken' });

      tx.set(slugRef, { userId: uid, businessId: bizRef.id, type: 'account', createdAt: FieldValue.serverTimestamp() });
      tx.set(bizRef, {
        ownerUid: uid, companyName: name, companySlug: slug, businessType,
        city: clip(body?.city, 80), state: clip(body?.state, 40), contactWhatsapp: clip(body?.contactWhatsapp, 30),
        initialSetupPending: mine.empty,
        onboardingDone: false, isSetupProcessDone: false, googleConnected: false,
        testimonialsCount: 0, collectionViewCount: 0,
        ppVisitCount: 0, googleRedirectCount: 0, whatsappClickCount: 0, inboxNewCount: 0,
        ...planFieldsFor(user), // plano do dono, público: as páginas não leem users/
        createdAt: FieldValue.serverTimestamp(),
      });
      if (mine.empty) {
        tx.update(userRef, { activeBusinessId: bizRef.id, initialSetupDraft: FieldValue.delete() });
      } else if (!user.activeBusinessId) {
        tx.update(userRef, { activeBusinessId: bizRef.id });
      }
    });
    return NextResponse.json({ id: bizRef.id });
  } catch (e: any) {
    if (e?.code === 'limit') return NextResponse.json({ error: 'limit', max: e.max }, { status: 403 });
    if (e?.code === 'slug_taken') return NextResponse.json({ error: 'slug_taken' }, { status: 409 });
    if (e?.code === 'unauthorized') return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    console.error('[business] criar', e?.message);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
