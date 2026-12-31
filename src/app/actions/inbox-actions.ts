'use server';

import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { updateInbox, type InboxAction } from '@/lib/inbox-state';

export async function changeInboxAction(token: string, businessId: string, action: InboxAction, id?: string) {
  const user = await adminAuth().verifyIdToken(token);
  return updateInbox(
    adminDb(),
    {
      uid: user.uid,
      verifiedEmail: user.email_verified ? user.email : undefined,
      name: user.name || user.email?.split('@')[0],
    },
    businessId,
    action,
    id,
  );
}
