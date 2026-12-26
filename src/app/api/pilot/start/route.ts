import { NextResponse, after } from 'next/server';
import { enrichDemoWithAI } from '@/lib/demo-ai';
import { planFieldsFor } from '@/lib/business-plan-sync';
import { createHash } from 'node:crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { acquisitionFields } from '@/lib/attribution';
import { PILOT_MS } from '@/lib/trial';
import { seedDemoData, demoTypeOrDefault, demoCompanyName, DEMO_COUNTERS, DEMO_PLACE_ID, DEMO_MAPS_URL } from '@/lib/demo-seed';

export const maxDuration = 60;

/** Máximo de pilotos novos por IP por dia (cada piloto é uma conta anônima nova). */
const MAX_PER_IP_PER_DAY = 15;

/**
 * Começa o piloto de 5 minutos de uma conta ANÔNIMA recém-criada no navegador.
 * O prazo é decidido aqui (relógio do servidor) e gravado em users/{uid}.pilotEndsAt; o cliente não escreve o plano.
 * Chamar de novo para o mesmo uid devolve o prazo já gravado (não reinicia o contador).
 */
export async function POST(req: Request) {
  const idToken = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let decoded: any;
  try { decoded = await adminAuth().verifyIdToken(idToken); } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }
  if (decoded?.firebase?.sign_in_provider !== 'anonymous') return NextResponse.json({ error: 'not_anonymous' }, { status: 403 });
  const uid: string = decoded.uid;
  const body = await req.json().catch(() => null);
  const businessType = demoTypeOrDefault(body?.businessType);

  try {
    const db = adminDb();
    const ref = db.doc(`users/${uid}`);
    const existing = await ref.get();
    if (existing.exists) {
      const ends = existing.data()?.pilotEndsAt?.toMillis?.() ?? 0;
      return NextResponse.json({ ok: true, endsAt: ends, now: Date.now() });
    }

    // Limite diário por IP (hash curto, nunca o IP em texto puro).
    const ip = (req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown').split(',')[0].trim();
    const ipHash = createHash('sha256').update(ip).digest('hex').slice(0, 16);
    const day = new Date().toISOString().slice(0, 10);
    const limitRef = db.doc(`rate_limits/pilot_${ipHash}_${day}`);
    let blocked = false;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(limitRef);
      const count = (snap.exists ? (snap.data()!.count as number) : 0) || 0;
      if (count >= MAX_PER_IP_PER_DAY) { blocked = true; return; }
      tx.set(limitRef, { action: 'pilot', count: count + 1, expireAt: new Date(Date.now() + 2 * 86400000) }, { merge: true });
    });
    if (blocked) return NextResponse.json({ error: 'limit' }, { status: 429 });

    const endsAt = Date.now() + PILOT_MS;
    const pilotSlug = `piloto-${Math.random().toString(36).substring(2, 8)}`;
    const bizRef = db.collection('businesses').doc();
    const userDoc = {
      name: 'Piloto',
      attribution: acquisitionFields(body?.attribution),
      email: null,
      isAdmin: false,
      membershipStatus: 'pilot',
      pilotStartedAt: FieldValue.serverTimestamp(),
      pilotEndsAt: Timestamp.fromMillis(endsAt),
      createdAt: FieldValue.serverTimestamp(),
      termsAccepted: true,
      termsAcceptedAt: FieldValue.serverTimestamp(),
      activeBusinessId: bizRef.id,
    };
    // A empresa do piloto nasce junto com a conta (o piloto não passa pelo cadastro).
    const batch = db.batch();
    batch.create(ref, userDoc);
    batch.create(db.doc(`slugs/${pilotSlug}`), { userId: uid, businessId: bizRef.id, type: 'account', createdAt: FieldValue.serverTimestamp() });
    batch.create(bizRef, {
      ownerUid: uid, companyName: demoCompanyName(businessType), companySlug: pilotSlug, businessType,
      isDemo: true, onboardingDone: true, isSetupProcessDone: true, googleConnected: true,
      googlePlaceId: DEMO_PLACE_ID, googleMapsUrl: DEMO_MAPS_URL, contactWhatsapp: '5585999990000',
      ...DEMO_COUNTERS,
      ...planFieldsFor(userDoc as any),
      createdAt: FieldValue.serverTimestamp(),
    });
    seedDemoData(db, batch, bizRef.id, businessType);
    await batch.commit();
    // A IA reescreve as respostas fictícias em segundo plano (a demo já abre com texto pronto).
    after(() => enrichDemoWithAI(bizRef.id, businessType, demoCompanyName(businessType), '5585999990000').catch((e) => console.error('[pilot:ai]', (e as Error).message)));
    return NextResponse.json({ ok: true, endsAt, now: Date.now() });
  } catch (e) {
    console.error('[pilot:start]', (e as Error).message);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
