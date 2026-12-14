import { onCall } from 'firebase-functions/v2/https';
import {
  db, HttpsError, now, newId, round2, requireAdmin, readBuckets, creditInTx, notifyInTx,
} from './common';

export const uploadMatchResults = onCall(async req => {
  requireAdmin(req);
  const matchId = Number(req.data?.matchId);
  const tournamentId = Number(req.data?.tournamentId);
  const playerIds: number[] = Array.isArray(req.data?.playerIds) ? req.data.playerIds.map(Number) : [];
  const ranks: number[] = Array.isArray(req.data?.rankPositions) ? req.data.rankPositions.map(Number) : [];
  const kills: number[] = Array.isArray(req.data?.kills) ? req.data.kills.map(Number) : [];
  const killAmounts: number[] = Array.isArray(req.data?.killAmounts) ? req.data.killAmounts.map(Number) : [];
  const rankPrizes: number[] = Array.isArray(req.data?.rankPrizeAmounts) ? req.data.rankPrizeAmounts.map(Number) : [];
  const count = playerIds.length;
  if (!Number.isSafeInteger(matchId) || matchId <= 0 || !Number.isSafeInteger(tournamentId) || tournamentId <= 0
    || count < 1 || count > 80 || [ranks, kills, killAmounts, rankPrizes].some(values => values.length !== count)) {
    throw new HttpsError('invalid-argument', 'Match results are incomplete or invalid.');
  }
  if (new Set(playerIds).size !== count || playerIds.some(id => !Number.isSafeInteger(id) || id <= 0)
    || ranks.some(value => !Number.isInteger(value) || value <= 0)
    || kills.some(value => !Number.isInteger(value) || value < 0)
    || killAmounts.some(value => !Number.isFinite(value) || value < 0)
    || rankPrizes.some(value => !Number.isFinite(value) || value < 0)) {
    throw new HttpsError('invalid-argument', 'Enter unique players, valid ranks, kills and non-negative prize amounts.');
  }
  const matchRef = db.doc(`matches/${matchId}`);
  const entries = await db.runTransaction(async tx => {
    const [matchSnap, registrationsSnap, oldResultsSnap, oldPrizesSnap] = await Promise.all([
      tx.get(matchRef),
      tx.get(db.collection('registrations').where('tournament_id', '==', tournamentId)),
      tx.get(db.collection('match_results').where('match_id', '==', matchId)),
      tx.get(db.collection('wallet_transactions').where('match_id', '==', matchId).where('type', '==', 'prize')),
    ]);
    if (!matchSnap.exists || Number(matchSnap.data()?.tournament_id) !== tournamentId) {
      throw new HttpsError('not-found', 'Match or tournament not found.');
    }
    if (matchSnap.data()?.status === 'completed' || !oldPrizesSnap.empty) {
      throw new HttpsError('failed-precondition', 'This match has already been settled. Contact support for a prize correction; results cannot be paid twice.');
    }
    const registrations = new Map(registrationsSnap.docs.map(doc => [String(doc.data().player_id), doc.data() as any]));
    if (playerIds.some(id => !registrations.has(String(id)))) {
      throw new HttpsError('failed-precondition', 'Every player must be registered for this tournament.');
    }
    const resultRows = playerIds.map((playerId, index) => {
      const registration = registrations.get(String(playerId));
      return {
        id: newId(), match_id: matchId, player_id: playerId, rank_position: ranks[index],
        kills: kills[index], kill_amount: round2(killAmounts[index]),
        rank_prize_amount: round2(rankPrizes[index]),
        total_payout: round2(kills[index] * killAmounts[index] + rankPrizes[index]),
        payout_player_id: Number(registration?.booked_by_player_id || playerId),
      };
    });
    const winner = resultRows.find(row => row.rank_position === 1);
    if (!winner) throw new HttpsError('invalid-argument', 'Assign rank 1 to the match winner.');
    const payouts = new Map<number, number>();
    for (const row of resultRows) if (row.total_payout > 0) {
      payouts.set(row.payout_player_id, round2((payouts.get(row.payout_player_id) || 0) + row.total_payout));
    }
    const payoutIds = [...payouts.keys()];
    const walletRefs = payoutIds.map(id => db.doc(`wallets/${id}`));
    const walletSnaps = await Promise.all(walletRefs.map(ref => tx.get(ref)));
    const participantIds = [...new Set([Number(matchSnap.data()?.player_a_id), Number(matchSnap.data()?.player_b_id)]
      .filter(id => Number.isSafeInteger(id) && id > 0))];
    const profileRefs = participantIds.map(id => db.doc(`player_profiles/${id}`));
    const profileSnaps = await Promise.all(profileRefs.map(ref => tx.get(ref)));
    if (profileSnaps.some(snap => !snap.exists)) throw new HttpsError('failed-precondition', 'A match participant profile is missing.');

    const timestamp = now();
    oldResultsSnap.docs.forEach(doc => tx.delete(doc.ref));
    resultRows.forEach(row => tx.create(db.doc(`match_results/${row.id}`), { ...row, created_at: timestamp, updated_at: timestamp }));
    payoutIds.forEach((playerId, index) => {
      creditInTx(tx, {
        player_id: playerId, type: 'prize', amount: payouts.get(playerId)!, bucket: 'winnings',
        reference_note: 'Match winnings', tournament_id: tournamentId,
        extra: { match_id: matchId },
      }, readBuckets(walletSnaps[index].data()));
    });
    for (const playerId of playerIds) {
      notifyInTx(tx, playerId, 'Match results published', 'Your match results are now available in Arena League.', 'success');
    }
    for (const [playerId, amount] of payouts) {
      notifyInTx(tx, playerId, 'Prize credited', `₹${amount} has been added to your winnings.`, 'success');
    }
    profileSnaps.forEach((snap, index) => {
      const profile = snap.data() as any;
      const playerId = participantIds[index];
      tx.update(profileRefs[index], {
        total_matches: Math.max(0, Number(profile.total_matches || 0) + 1),
        total_wins: Math.max(0, Number(profile.total_wins || 0) + Number(winner.player_id === playerId)),
        points: Math.max(0, Number(profile.points || 0) + Number(winner.player_id === playerId) * 10),
        updated_at: timestamp,
      });
    });
    tx.update(matchRef, { winner_id: winner.player_id, status: 'completed', updated_at: timestamp });
    return resultRows;
  });
  return entries;
});
