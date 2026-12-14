import { onCall } from 'firebase-functions/v2/https';
import { AggregateField } from 'firebase-admin/firestore';
import { db, requirePermission } from './common';

// Dashboard staff receive aggregate figures only, never individual wallet transactions.
export const getStaffDashboardMetrics = onCall(async req => {
  await requirePermission(req, 'dashboard');
  const [
    activeTournaments,
    players,
    pendingWalletRequests,
    depositTotal,
    registrations,
    communityPosts,
    activePolls,
    activeGiveaways,
  ] = await Promise.all([
    db.collection('public_tournaments').where('status', 'in', ['live', 'upcoming']).count().get(),
    db.collection('player_profiles').count().get(),
    db.collection('wallet_transactions').where('status', '==', 'pending').count().get(),
    db.collection('wallet_transactions').where('status', '==', 'approved').where('type', '==', 'deposit')
      .aggregate({ total: AggregateField.sum('amount') }).get(),
    db.collection('registrations').count().get(),
    db.collection('community_posts').count().get(),
    db.collection('polls').where('status', '==', 'active').count().get(),
    db.collection('giveaways').where('status', '==', 'active').count().get(),
  ]);
  return {
    active_tournaments: activeTournaments.data().count,
    total_players: players.data().count,
    pending_wallet_requests: pendingWalletRequests.data().count,
    total_deposits: Number(depositTotal.data().total || 0),
    total_registrations: registrations.data().count,
    total_community_posts: communityPosts.data().count,
    active_polls: activePolls.data().count,
    active_giveaways: activeGiveaways.data().count,
  };
});
