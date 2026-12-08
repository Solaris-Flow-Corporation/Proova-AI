import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { Resend } from 'resend';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isAccessLocked } from '@/lib/trial';
import { mailFrom } from '@/lib/mail';
import { SITE_URL } from '@/lib/site';
import { escapeHtml } from '@/lib/feedback-alert';

const MAX_MEMBERS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Convidar ou remover alguém da equipe de UMA empresa, com acesso ao Inbox dela. Só o dono da empresa (com plano ativo). Body: { businessId, email, action }. */
export async function POST(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  let uid: string;
  try { uid = (await adminAuth().verifyIdToken(token)).uid; } catch { return NextResponse.json({ error: 'unauthorized' }, { status: 401 }); }
  const body = await req.json().catch(() => null);
  const email = String(body?.email || '').trim().toLowerCase();
  const action = body?.action;
  if (!EMAIL_RE.test(email) || email.length > 200 || (action !== 'invite' && action !== 'remove')) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const businessId = String(body?.businessId || '');
  if (!businessId || businessId.includes('/')) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const db = adminDb();
  const owner = (await db.doc(`users/${uid}`).get()).data();
  if (!owner || isAccessLocked(owner)) return NextResponse.json({ error: 'plan_required' }, { status: 403 });
  const bizSnap = await db.doc(`businesses/${businessId}`).get();
  // Só a pessoa dona da empresa convida ou remove a equipe dela.
  if (!bizSnap.exists || bizSnap.data()?.ownerUid !== uid) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const biz = bizSnap.data()!;
  // Equipe: businesses/{id}/members/{e-mail}. O campo `email` permite achar todas as empresas de um e-mail (collection group).
  const memberRef = db.doc(`businesses/${businessId}/members/${email}`);

  if (action === 'remove') {
    await memberRef.delete();
    return NextResponse.json({ ok: true });
  }

  if (email === String(owner.email || '').toLowerCase()) return NextResponse.json({ error: 'self' }, { status: 400 });
  const count = (await db.collection(`businesses/${businessId}/members`).count().get()).data().count;
  if (!(await memberRef.get()).exists && count >= MAX_MEMBERS) return NextResponse.json({ error: 'limit' }, { status: 400 });
  await memberRef.set({ email, invitedAt: FieldValue.serverTimestamp() }, { merge: true });

  try {
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      await new Resend(apiKey).emails.send({
        from: mailFrom('Proova AI'), to: [email],
        subject: `${biz.companyName || 'Uma empresa'} convidou você para o Inbox no Proova AI`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;line-height:1.5;color:#111"><p>Olá!</p><p><b>${escapeHtml(biz.companyName || 'Uma empresa')}</b> deu a você acesso ao Inbox privado de críticas no Proova AI, para ajudar a responder os clientes.</p><p style="margin:20px 0"><a href="${SITE_URL}/login?convite=${businessId}" style="background:#f97316;color:#fff;padding:11px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir o Inbox</a></p><p style="color:#666;font-size:12px">Entre com o Google usando este e-mail (${escapeHtml(email)}).</p></div>`,
      });
    }
  } catch (e) { console.error('[team] convite', (e as Error).message); }
  return NextResponse.json({ ok: true });
}
