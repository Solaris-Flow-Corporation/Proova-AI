import { initializeFirebase } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

/**
 * Se `slug` é um link antigo (a empresa trocou de link), devolve o link atual; senão null.
 * Segue até 5 trocas seguidas (A → B → C). Usado pelas páginas /pp e /c para redirecionar com 308.
 */
export async function getSlugRedirect(rawSlug: string): Promise<string | null> {
  try {
    const { firestore } = initializeFirebase();
    let slug = decodeURIComponent(rawSlug).toLowerCase().trim();
    let target: string | null = null;
    for (let hop = 0; hop < 5; hop++) {
      const snap = await getDoc(doc(firestore, 'slugs', slug));
      const d = snap.exists() ? snap.data() : null;
      if (d?.type !== 'redirect' || typeof d.to !== 'string' || !d.to) break;
      target = d.to;
      slug = d.to;
    }
    return target;
  } catch {
    return null;
  }
}
