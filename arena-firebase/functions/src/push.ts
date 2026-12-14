import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { now, newId } from './common';
import { onCall } from 'firebase-functions/v2/https';
import { db, HttpsError, requireAdmin } from './common';

export const deliverPlayerNotification = onDocumentCreated('notifications/{notificationId}', async event => {
  const notification = event.data?.data() as any;
  if (!notification) return;
  const playerId = Number(notification.player_id);
  if (!Number.isSafeInteger(playerId) || playerId <= 0) return;
  const profile = await db.doc(`player_profiles/${playerId}`).get();
  const uid = String(profile.data()?.uid || '');
  if (!uid) return;
  const tokenDoc = await db.doc(`device_tokens/${uid}`).get();
  const token = String(tokenDoc.data()?.token || '');
  if (!token) return;
  try {
    await getMessaging().send({
      token,
      notification: {
        title: String(notification.title || 'Arena League').slice(0, 120),
        body: String(notification.message || '').slice(0, 500),
      },
      data: { url: '/notifications', notificationId: event.params.notificationId },
      android: { priority: 'high', notification: { channelId: 'arena_updates' } },
    });
  } catch (error: any) {
    if (error?.code === 'messaging/registration-token-not-registered' || error?.code === 'messaging/invalid-registration-token') {
      await tokenDoc.ref.delete();
      return;
    }
    throw error;
  }
});

export const sendAdminAnnouncement = onCall(async request => {
  requireAdmin(request);
  const title = String(request.data?.title || '').trim().slice(0, 120);
  const message = String(request.data?.message || '').trim().slice(0, 500);
  if (!title || !message) throw new HttpsError('invalid-argument', 'Announcement title and message are required.');
  const tokens = await db.collection('device_tokens').select('token').get();
  const values = [...new Set(tokens.docs.map(doc => String(doc.data().token || '')).filter(Boolean))];
  let sent = 0;
  let failed = 0;
  for (let offset = 0; offset < values.length; offset += 500) {
    const batch = values.slice(offset, offset + 500);
    const result = await getMessaging().sendEachForMulticast({
      tokens: batch,
      notification: { title, body: message },
      data: { url: '/notifications' },
      android: { priority: 'high', notification: { channelId: 'arena_updates' } },
    });
    sent += result.successCount;
    failed += result.failureCount;
  }
  return { sent, failed };
});

export const notifyTournamentStart = onDocumentUpdated('public_tournaments/{tournamentId}', async event => {
  const before = event.data?.before.data() as any;
  const after = event.data?.after.data() as any;
  if (!before || !after || before.status === 'live' || after.status !== 'live') return;
  const tournamentId = Number(event.params.tournamentId);
  const registrations = await db.collection('registrations').where('tournament_id', '==', tournamentId).get();
  const playerIds = [...new Set(registrations.docs.map(doc => Number(doc.data().player_id))
    .filter(id => Number.isSafeInteger(id) && id > 0))];
  for (let offset = 0; offset < playerIds.length; offset += 400) {
    const batch = db.batch();
    for (const playerId of playerIds.slice(offset, offset + 400)) {
      const ref = db.doc(`notifications/${newId()}`);
      batch.set(ref, {
        id: ref.id, player_id: playerId, title: 'Tournament started',
        message: `${String(after.title || 'Your tournament')} is now live. Open Arena League for match details.`,
        type: 'tournament', is_read: false, created_at: now(),
      });
    }
    await batch.commit();
  }
});
