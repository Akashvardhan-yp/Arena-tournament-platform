export * from './wallet';
export * from './payments-admin';
export * from './tournaments';
export * from './growth';
export * from './rewards';
export * from './membership';
import { onCall } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { db, requireAuth, requireAdmin, HttpsError } from './common';

// First sign-in bootstrap: emails listed in settings_private/admins become admins.
export const syncRoles = onCall(async req => {
  const { uid, email } = requireAuth(req);
  const list = (((await db.doc('settings_private/admins').get()).data() as any)?.emails || []).map((e: string) => e.toLowerCase());
  const roles = list.includes(email) ? ['admin'] : ((req.auth!.token as any).roles || []);
  await getAuth().setCustomUserClaims(uid, { roles });
  return { roles };
});
export const setUserRole = onCall(async req => {
  requireAdmin(req);
  const u = await getAuth().getUserByEmail(String(req.data?.email || '').toLowerCase()).catch(() => null);
  if (!u) throw new HttpsError('not-found', 'No such user');
  await getAuth().setCustomUserClaims(u.uid, { roles: req.data?.role ? [String(req.data.role)] : [] });
  return { ok: true };
});

export * from './push';

export * from './matches';
export * from './analytics';
