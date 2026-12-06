import { createHash } from 'node:crypto';
import type { MulticastMessage, SendResponse } from 'firebase-admin/messaging';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';

/**
 * Aparelhos com aviso push: um documento por aparelho em users/{uid}/devices/{sha256(token)}.
 * O dono lê e grava os próprios (regras do Firestore); o servidor lê para enviar e apaga tokens mortos.
 * Documentos que começam com "_" são do servidor (ex.: _diag, o último envio).
 * Migração sozinha: tokens que ainda estão em user_push/{uid} (formato antigo) passam para cá na primeira leitura.
 */
export const deviceId = (token: string) => createHash('sha256').update(token).digest('hex');

export async function getPushTokens(uid: string): Promise<string[]> {
  const db = adminDb();
  const legacyRef = db.doc(`user_push/${uid}`);
  const [devices, legacy] = await Promise.all([db.collection(`users/${uid}/devices`).limit(20).get(), legacyRef.get()]);
  const tokens = new Set<string>();
  for (const d of devices.docs) {
    const t = d.data().token;
    if (!d.id.startsWith('_') && typeof t === 'string' && t) tokens.add(t);
  }
  const old: string[] = (legacy.data()?.tokens || []).filter((t: unknown) => typeof t === 'string' && t);
  if (old.length) {
    try {
      const batch = db.batch();
      for (const t of old) {
        if (!tokens.has(t)) batch.set(db.doc(`users/${uid}/devices/${deviceId(t)}`), { token: t, ua: 'migrado', lastSeenAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      batch.set(legacyRef, { tokens: [] }, { merge: true });
      await batch.commit();
      old.forEach((t) => tokens.add(t));
    } catch (e) {
      console.error('[push-devices] migração', (e as Error).message);
      old.forEach((t) => tokens.add(t));
    }
  }
  return Array.from(tokens);
}

/** Tokens que o FCM disse que não existem mais. `invalid-argument` é problema da mensagem, não do aparelho, e só conta se pedido. */
export function findDeadTokens(tokens: string[], responses: SendResponse[], opts: { invalidArgument?: boolean } = {}): string[] {
  const { invalidArgument = true } = opts;
  return tokens.filter((_, i) => {
    const code = responses[i]?.error?.code || '';
    return !responses[i]?.success && (code.includes('not-registered') || code.includes('invalid-registration-token') || (invalidArgument && code.includes('invalid-argument')));
  });
}

export async function prunePushTokens(uid: string, dead: string[]) {
  if (!dead.length) return;
  const db = adminDb();
  const batch = db.batch();
  for (const t of dead) batch.delete(db.doc(`users/${uid}/devices/${deviceId(t)}`));
  await batch.commit().catch((e) => console.error('[push-devices] limpeza', (e as Error).message));
}

/** Diagnóstico do último envio (visível ao dono em users/{uid}/devices/_diag). */
export async function setPushDiag(uid: string, data: Record<string, unknown>) {
  await adminDb().doc(`users/${uid}/devices/_diag`).set({ lastSend: { at: FieldValue.serverTimestamp(), ...data } }, { merge: true }).catch(() => {});
}

export type { MulticastMessage };
