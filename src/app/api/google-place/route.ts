import { scheduleCompany } from '@/lib/reviews/queue';
import { validLocation, needsInitialSetup } from '@/lib/initial-setup';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isValidPlaceId, parseGoogleLink, reviewLinkFor } from '@/lib/google-place';
import { ownedBusiness } from '@/lib/owner-business';
import { resolvePlaceIdFromLink } from '@/lib/google-place-resolve';

/**
 * Salva (ou remove) a empresa do Google de uma empresa do usuário logado (body.businessId; padrão: a ativa).
 * Aceita { placeId } (vindo da busca), { url } (link colado manualmente) ou { clear: true }.
 * Grava pelo servidor para não depender das regras do Firestore e validar o link.
 */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(token)).uid; }
  catch (e) {
    console.error('[google-place] token recusado:', (e as Error).message);
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad_request' }, { status: 400 }); }

  const update: Record<string, unknown> = {};
  const setup = body?.finishSetup === true;
  if (setup && (typeof body.city !== 'string' || typeof body.state !== 'string' ||
      !validLocation(body.city, body.state) || !body.businessId || body.clear)) {
    return NextResponse.json({ error: 'invalid_location' }, { status: 400 });
  }
  if (body?.clear === true) {
    update.googlePlaceId = '';
    update.googleMapsUrl = '';
  } else if (body?.placeId !== undefined) {
    if (!isValidPlaceId(body.placeId)) return NextResponse.json({ error: 'invalid_place' }, { status: 400 });
    update.googlePlaceId = body.placeId;
    update.googleMapsUrl = reviewLinkFor(body.placeId);
  } else if (typeof body?.url === 'string') {
    const parsed = parseGoogleLink(body.url);
    if (!parsed) return NextResponse.json({ error: 'invalid_link' }, { status: 400 });
    // Tenta descobrir o place id pelo link (segue redirecionamentos de links curtos).
    const resolved = parsed.placeId ? { placeId: parsed.placeId } : await resolvePlaceIdFromLink(body.url);
    if (resolved.placeId) {
      update.googlePlaceId = resolved.placeId;
      update.googleMapsUrl = reviewLinkFor(resolved.placeId);
    } else {
      update.googleMapsUrl = parsed.url;
      update.googlePlaceId = '';
    }
  } else if (!setup || body.skipGoogle !== true) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  // Cidade/UF opcionais enviados junto (ex.: preenchidos antes de buscar a empresa).
  const city = typeof body?.city === 'string' ? body.city.trim().slice(0, 80) : '';
  const state = typeof body?.state === 'string' ? body.state.trim().toUpperCase() : '';
  if (city && /^[A-Z]{2}$/.test(state)) { update.city = city; update.state = state; }

  try {
    const userSnap = await adminDb().doc(`users/${uid}`).get();
    const biz = await ownedBusiness(uid, userSnap.data(), typeof body?.businessId === 'string' ? body.businessId : null);
    if (!biz || (setup && biz.id !== body.businessId)) return NextResponse.json({ error: 'no_business' }, { status: 404 });
    const businessRef = adminDb().doc(`businesses/${biz.id}`);
    update.updatedAt = FieldValue.serverTimestamp();
    const saved = await adminDb().runTransaction(async tx => {
      const current = (await tx.get(businessRef)).data();
      if (!current || current.ownerUid !== uid || (setup && !needsInitialSetup(current, 1))) return false;
      tx.update(businessRef, { ...update, ...(setup && { initialSetupPending: false }) });
      if (setup) tx.update(adminDb().doc(`users/${uid}`), { initialSetupDraft: FieldValue.delete() });
      if ('googlePlaceId' in update && current.googlePlaceId !== update.googlePlaceId) {
        // Mantém o intervalo e a cota diária da empresa, mesmo ao trocar ou remover o local.
        tx.delete(adminDb().collection('review_imports').doc(biz.id));
        tx.update(businessRef, {reviewsBackfilled:false, lastReviewRunId:FieldValue.delete()});
        scheduleCompany(tx, adminDb(), biz.id, {...current, ...update});
      }
      return true;
    });
    if (!saved) return NextResponse.json({ error: 'setup_closed' }, { status: 409 });
    return NextResponse.json({ ok: true, setupSaved: setup, googlePlaceId: update.googlePlaceId ?? null, googleMapsUrl: update.googleMapsUrl ?? null });
  } catch (e) {
    console.error('[google-place] falha ao gravar:', (e as Error).message);
    return NextResponse.json({ error: 'server' }, { status: 500 });
  }
}
