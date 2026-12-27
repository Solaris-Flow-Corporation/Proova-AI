import { createHash, createHmac, hkdfSync } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { safeEqual } from "../../lib/safe-equal";
import { normalizeSlugInput } from "../../lib/slug";
import { googleLink } from "./google-link";

// Mantém os links públicos do gerador separados dos slugs de contas e de /c e /pp.
const collection = "qr_links";

export function shortDestination(value: unknown) {
  if (typeof value !== "string") return null;
  const url = googleLink(value);
  // Deve continuar válido ao passar novamente pela validação no redirecionamento.
  return url && url.length <= 1000 ? url : null;
}

// Somente pares nome/destino devolvidos pelo Places podem reservar nomes públicos.
// A chave para assinar os resultados é derivada no servidor e específica do gerador.
export function placeSignature(url: string, name: string) {
  const secret = process.env.GOOGLE_MAPS_API_KEY;
  if (!secret) return undefined;
  const key = hkdfSync("sha256", secret, "", "proova:qr-place:v1", 32);
  return createHmac("sha256", Buffer.from(key))
    .update(JSON.stringify([url, name]))
    .digest("hex");
}

export function verifiedName(url: string, name: unknown, signature: unknown) {
  if (
    typeof name !== "string" ||
    name.length > 500 ||
    typeof signature !== "string" ||
    signature.length !== 64
  )
    return undefined;
  return safeEqual(signature, placeSignature(url, name)) ? name : undefined;
}

export function shortCodes(url: string, name?: string) {
  const hash = createHash("sha256").update(url).digest("hex");
  const slug = normalizeSlugInput(name || "")
    .slice(0, 24)
    .replace(/^-+|-+$/g, "");
  return slug
    ? [slug, slug + "-" + hash.slice(0, 5), hash.slice(0, 12)]
    : [hash.slice(0, 8), hash.slice(0, 12)];
}

export function reserveLink(db: Firestore, url: string, name?: string) {
  return db.runTransaction(async (tx) => {
    for (const code of shortCodes(url, name)) {
      const ref = db.collection(collection).doc(code);
      const snap = await tx.get(ref);
      if (!snap.exists) {
        tx.create(ref, { url });
        return code;
      }
      if (snap.get("url") === url) return code;
    }
    // Nunca alterar o destino de um endereço já compartilhado.
    throw new Error("Nenhum endereço disponível.");
  });
}

export async function resolveLink(db: Firestore, code: string) {
  const doc = await db.collection(collection).doc(code).get();
  return shortDestination(doc.get("url"));
}
