import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  db, HttpsError, now, newId, round2, getEconomy, requireAuth, requireAdmin, myPlayer,
  walletRef, readBuckets, creditInTx, notifyInTx,
} from './common';

// ================= Monthly referral leaderboard =================
// Rank = number of QUALIFIED referrals (referred player made a qualifying deposit) in the calendar month.
export async function monthStats(month: string) {
  const q = await db.collection('referrals').where('qualified_month', '==', month).get();
  const counts = new Map<number, number>();
  q.docs.forEach(d => { const r: any = d.data(); counts.set(r.referrer_player_id, (counts.get(r.referrer_player_id) || 0) + 1); });
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([player_id, referrals], i) => ({ rank: i + 1, player_id, referrals }));
  const names = await Promise.all(rows.slice(0, 50).map(r => db.doc(`player_profiles/${r.player_id}`).get()));
  return rows.slice(0, 50).map((r, i) => ({ ...r, username: (names[i].data() as any)?.username || 'Player' }));
}

export const getReferralLeaderboard = onCall(async req => {
  requireAuth(req);
  const eco = await getEconomy();
  const month = String(req.data?.month || now().slice(0, 7));
  return { month, rewards: eco.referral.leaderboard_rewards, enabled: eco.referral.leaderboard_enabled, rows: await monthStats(month) };
});

export async function payoutReferralMonth(month: string) {
  const eco = await getEconomy();
  const lockRef = db.doc(`referral_payouts/${month}`);
  if ((await lockRef.get()).exists) return { skipped: true };
  const rows = await monthStats(month);
  await lockRef.set({ month, created_at: now(), paid: [] });
  const paid: any[] = [];
  for (const rw of eco.referral.leaderboard_rewards) {
    const row = rows[rw.rank - 1];
    if (!row || rw.reward <= 0) continue;
    await db.runTransaction(async tx => {
      const w = await tx.get(walletRef(row.player_id));
      creditInTx(tx, { player_id: row.player_id, type: 'bonus', amount: rw.reward, bucket: 'bonus', reference_note: `Referral leaderboard ${month} – rank #${rw.rank}` }, readBuckets(w.data()));
      notifyInTx(tx, row.player_id, 'Referral leaderboard reward', `You ranked #${rw.rank} in ${month}. ₹${rw.reward} bonus credited.`, 'success');
    });
    paid.push({ ...row, reward: rw.reward });
  }
  await lockRef.update({ paid });
  return { paid };
}
// Runs on the 1st of every month (IST) and closes the previous month.
export const closeReferralMonth = onSchedule({ schedule: '5 0 1 * *', timeZone: 'Asia/Kolkata' }, async () => {
  const d = new Date(); d.setMonth(d.getMonth() - 1);
  await payoutReferralMonth(d.toISOString().slice(0, 7));
});
export const adminCloseReferralMonth = onCall(async req => { requireAdmin(req); return payoutReferralMonth(String(req.data?.month)); });

// ================= Affiliate (YouTube) program =================
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export const submitAffiliateVideo = onCall(async req => {
  const { email } = requireAuth(req);
  const eco = await getEconomy();
  if (!eco.affiliate.enabled) throw new HttpsError('failed-precondition', 'Affiliate program is paused');
  const p = await myPlayer(email);
  const vid = youtubeId(String(req.data?.url || ''));
  if (!vid) throw new HttpsError('invalid-argument', 'Enter a valid YouTube link');
  const mine = await db.collection('affiliate_videos').where('player_id', '==', p.id).get();
  if (mine.size >= eco.affiliate.max_videos_per_user) throw new HttpsError('resource-exhausted', 'Video limit reached');
  if (!(await db.collection('affiliate_videos').where('youtube_id', '==', vid).limit(1).get()).empty) throw new HttpsError('already-exists', 'This video is already submitted');
  const id = newId();
  await db.doc(`affiliate_videos/${id}`).set({
    id, player_id: p.id, username: p.username, url: req.data.url, youtube_id: vid, title: null, channel_id: null,
    status: eco.affiliate.require_approval ? 'pending' : 'active', views_at_start: 0, views_now: 0, paid_amount: 0,
    window_start: null, window_end: null, created_at: now(), updated_at: now(),
  });
  return { id };
});

export const reviewAffiliateVideo = onCall(async req => {
  const { email } = requireAdmin(req);
  const eco = await getEconomy();
  const ref = db.doc(`affiliate_videos/${Number(req.data?.id)}`);
  const d: any = (await ref.get()).data();
  if (!d) throw new HttpsError('not-found', 'Video not found');
  if (req.data?.status !== 'approved') { await ref.update({ status: 'rejected', reviewed_by: email, updated_at: now() }); return { ok: true }; }
  // Snapshot current views as the baseline; only views gained inside the window earn rewards.
  const stats = await fetchYoutubeViews([d.youtube_id]);
  const base = stats[d.youtube_id]?.views ?? 0;
  const start = new Date(); const end = new Date(Date.now() + eco.affiliate.window_days * 86400000);
  await ref.update({ status: 'active', reviewed_by: email, views_at_start: base, views_now: base, title: stats[d.youtube_id]?.title || null,
    window_start: start.toISOString(), window_end: end.toISOString(), updated_at: now() });
  return { ok: true };
});

async function fetchYoutubeViews(ids: string[]): Promise<Record<string, { views: number; title: string }>> {
  const key = ((await db.doc('settings_private/youtube').get()).data() as any)?.api_key;
  if (!key) throw new HttpsError('failed-precondition', 'Admin has not set the YouTube API key yet');
  const out: Record<string, { views: number; title: string }> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids.slice(i, i + 50).join(',')}&key=${key}`);
    const j: any = await r.json();
    (j.items || []).forEach((it: any) => { out[it.id] = { views: +it.statistics?.viewCount || 0, title: it.snippet?.title || '' }; });
  }
  return out;
}

/** Updates view counts; when a window ends, pays rate_per_1000_views for views gained inside the window. */
export async function syncAffiliate() {
  const eco = await getEconomy();
  const q = await db.collection('affiliate_videos').where('status', '==', 'active').get();
  if (q.empty) return { updated: 0 };
  const stats = await fetchYoutubeViews(q.docs.map(d => d.data().youtube_id));
  let paidCount = 0;
  for (const doc of q.docs) {
    const v: any = doc.data(); const s = stats[v.youtube_id];
    if (!s) { await doc.ref.update({ status: 'removed', updated_at: now() }); continue; }
    const ended = v.window_end && v.window_end <= now();
    const gained = Math.max(0, s.views - v.views_at_start);
    if (!ended) { await doc.ref.update({ views_now: s.views, updated_at: now() }); continue; }
    const qualifies = gained >= eco.affiliate.min_views;
    const amount = qualifies ? Math.min(round2(gained / 1000 * eco.affiliate.rate_per_1000_views), eco.affiliate.max_payout_per_video) : 0;
    await db.runTransaction(async tx => {
      const fresh: any = (await tx.get(doc.ref)).data();
      if (fresh.status !== 'active') return;
      if (amount > 0) {
        const w = await tx.get(walletRef(v.player_id));
        creditInTx(tx, { player_id: v.player_id, type: 'affiliate_reward', amount, bucket: eco.affiliate.payout_bucket, reference_note: `Affiliate: ${gained} views` }, readBuckets(w.data()));
        notifyInTx(tx, v.player_id, 'Affiliate reward', `Your video earned ₹${amount} (${gained} views).`, 'success');
      }
      tx.update(doc.ref, { status: 'paid', views_now: s.views, views_gained: gained, paid_amount: amount, updated_at: now() });
    });
    if (amount > 0) paidCount++;
  }
  return { updated: q.size, paid: paidCount };
}
export const affiliateSyncJob = onSchedule({ schedule: 'every 6 hours', timeZone: 'Asia/Kolkata' }, async () => { await syncAffiliate(); });
export const adminSyncAffiliate = onCall(async req => { requireAdmin(req); return syncAffiliate(); });
