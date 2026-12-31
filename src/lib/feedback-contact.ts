import { FieldValue, type DocumentReference, type Transaction, type Firestore } from 'firebase-admin/firestore';
import { stars } from './metrics';

const WINDOW_MS = 30 * 60 * 1000;

export function contactFields(privateInbox: boolean, email: string, contact: string | null) {
  const userEmail = email.trim().toLowerCase();
  const value = contact || userEmail;
  return {
    fields: {
      hasContact: !!value,
      ...(privateInbox ? { userEmail } : {}),
      ...(privateInbox && contact ? { contactInfo: contact, contactAt: FieldValue.serverTimestamp() } : {}),
    },
    separate:
      !privateInbox && value
        ? { contact: value, ...(userEmail ? { userEmail } : {}), createdAt: FieldValue.serverTimestamp() }
        : null,
  };
}

export async function attachFeedbackContact(
  db: Firestore,
  businessId: string,
  collection: 'private_feedbacks' | 'testimonials',
  id: string,
  contact: string,
) {
  const company = db.collection('businesses').doc(businessId);
  const ref = company.collection(collection).doc(id);
  const separate = company.collection('testimonial_contacts').doc(id);
  return db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) return { error: 'not_found', status: 404 } as const;
    const created = data.createdAt?.toMillis?.();
    const now = Date.now();
    if (!created || created > now || now - created > WINDOW_MS || data.anonymizedAt) {
      return { error: 'expired', status: 410 } as const;
    }
    const rating = stars(data.rating);
    if (!rating || rating > 3) return { error: 'not_allowed', status: 403 } as const;
    if (
      data.hasContact ||
      data.contactInfo ||
      data.userEmail ||
      (collection === 'testimonials' && (await tx.get(separate)).exists)
    ) {
      return { error: 'already_sent', status: 409 } as const;
    }
    const { fields, separate: record } = contactFields(collection === 'private_feedbacks', '', contact);
    if (record) tx.create(separate, record);
    tx.update(ref, fields);
    return { rating, userName: data.userName || 'Cliente' } as const;
  });
}

// Somente na passagem de migração. Duas consultas de campo único, sem ler o texto do depoimento.
export async function legacyContacts(tx: Transaction, business: DocumentReference) {
  const publicDocs = business.collection('testimonials');
  const pages = await Promise.all(
    ['contactInfo', 'userEmail'].map((field) =>
      tx.get(
        publicDocs.where(field, '>', '').limit(4).select('userEmail', 'contactInfo', 'contactAt', 'createdAt'),
      ),
    ),
  );
  const docs = new Map(pages.flatMap((page) => page.docs).map((d) => [d.id, d]));
  const writes = await Promise.all(
    [...docs.values()].map(async (d) => {
      const ref = business.collection('testimonial_contacts').doc(d.id);
      const saved = (await tx.get(ref)).data();
      const old = d.data();
      const contact = saved?.contact || old.contactInfo || old.userEmail;
      return () => {
        tx.set(
          ref,
          {
            contact,
            createdAt: saved?.createdAt ?? old.contactAt ?? old.createdAt ?? FieldValue.serverTimestamp(),
            ...(old.userEmail ? { legacyEmail: old.userEmail } : {}),
            ...(old.contactInfo ? { legacyContact: old.contactInfo } : {}),
          },
          { merge: true },
        );
        tx.update(d.ref, {
          hasContact: true,
          userEmail: FieldValue.delete(),
          contactInfo: FieldValue.delete(),
          contactAt: FieldValue.delete(),
        });
      };
    }),
  );
  return { writes, more: pages.some((p) => p.size === 4) };
}
