import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';

const MAX_DEVICES = 5;

async function deviceId(token: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Registra (ou renova) este aparelho em users/{uid}/devices e mantém só os 5 mais recentes. */
export async function registerDevice(db: Firestore, uid: string, token: string) {
  const id = await deviceId(token);
  await setDoc(doc(db, 'users', uid, 'devices', id), { token, ua: String(navigator.userAgent || '').slice(0, 200), lastSeenAt: serverTimestamp() }, { merge: true });
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'devices'), limit(30)));
    const others = snap.docs
      .filter((d) => d.id !== id && !d.id.startsWith('_'))
      .map((d) => ({ ref: d.ref, at: (d.data().lastSeenAt?.toMillis?.() as number) || 0 }))
      .sort((a, b) => b.at - a.at);
    await Promise.all(others.slice(MAX_DEVICES - 1).map((o) => deleteDoc(o.ref)));
  } catch { /* limpeza é opcional */ }
}

/** Esquece este aparelho (o usuário desativou os avisos). */
export async function forgetDevice(db: Firestore, uid: string, token: string) {
  await deleteDoc(doc(db, 'users', uid, 'devices', await deviceId(token)));
}
