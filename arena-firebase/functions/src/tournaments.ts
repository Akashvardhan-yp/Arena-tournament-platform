import { onCall } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import {
  db, HttpsError, now, newId, round2, requireAuth, requireAdmin, requireAnyPermission, myPlayer,
  walletRef, readBuckets, debitForEntryInTx, notifyInTx, getEconomy, requireMoneyFeaturesEnabled,
} from './common';

// Paid tournament entries are settled only on the server. The deterministic
// player/tournament membership document makes retries idempotent.

/** Server-side five-minute holds for paid tournament slots (client rules only permit free holds). */
export const holdPaidTournamentSlots = onCall(async req => {
  await requireMoneyFeaturesEnabled();
  const { email, uid } = requireAuth(req);
  const player = await myPlayer(email);
  if (player.status !== 'active' || (player.uid && player.uid !== uid)) {
    throw new HttpsError('permission-denied', 'An active player profile is required.');
  }
  const tournamentId = Number(req.data?.tournamentId);
  const slots: number[] = Array.isArray(req.data?.slotNumbers)
    ? [...new Set<number>(req.data.slotNumbers.map((value: unknown) => Number(value)))] : [];
  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0 || !slots.length || slots.length > 30
    || slots.some(slot => !Number.isSafeInteger(slot) || slot <= 0)) {
    throw new HttpsError('invalid-argument', 'Select valid tournament slots.');
  }
  const tournamentRef = db.doc(`public_tournaments/${tournamentId}`);
  const profileRef = db.doc(`player_profiles/${player.id}`);
  const registrationRefs = slots.map(slot => db.doc(`registrations/${tournamentId}_${slot}`));
  const lockRefs = slots.map(slot => db.doc(`slot_locks/${tournamentId}_${slot}`));
  const membershipRef = db.doc(`tournament_player_entries/${tournamentId}_${player.id}`);

  return db.runTransaction(async tx => {
    const [tournamentSnap, profileSnap, membershipSnap, ...slotSnaps] = await Promise.all([
      tx.get(tournamentRef), tx.get(profileRef), tx.get(membershipRef),
      ...registrationRefs.map(ref => tx.get(ref)), ...lockRefs.map(ref => tx.get(ref)),
    ]);
    if (!tournamentSnap.exists) throw new HttpsError('not-found', 'Tournament not found.');
    const tournament = tournamentSnap.data() as any;
    if (Number(tournament.entry_fee || 0) <= 0 || Number(tournament.entry_coins || 0) !== 0
      || tournament.is_sunday_special === true) return { handled: false };
    if (!['upcoming', 'live'].includes(String(tournament.status))) {
      throw new HttpsError('failed-precondition', 'Tournament is not accepting bookings.');
    }
    if (!profileSnap.exists || profileSnap.data()?.status !== 'active') {
      throw new HttpsError('permission-denied', 'Player account is not active.');
    }
    if (membershipSnap.exists) throw new HttpsError('already-exists', 'You have already joined this tournament.');
    const capacity = Number(tournament.max_participants || 0);
    const registrationSnaps = slotSnaps.slice(0, slots.length);
    const lockSnaps = slotSnaps.slice(slots.length);
    // Multi-slot holds are all-or-nothing, so failed selections do not leave
    // some slots reserved while the dialog reports that booking failed.
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i], registration = registrationSnaps[i], lock = lockSnaps[i];
      if (capacity < 1 || slot > capacity || registration.exists) {
        return { handled: true, slots: [] };
      }
      if (lock.exists) {
        const old = lock.data() as any;
        const oldExpiry = old.expires_at?.toDate ? old.expires_at.toDate().getTime() : new Date(old.expires_at || 0).getTime();
        if (String(old.locked_by_player_id) !== String(player.id) && oldExpiry > Date.now()) {
          return { handled: true, slots: [] };
        }
      }
    }
    const expiresAt = Timestamp.fromMillis(Date.now() + 5 * 60 * 1000);
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      tx.set(lockRefs[i], {
        id: `${tournamentId}_${slot}`, tournament_id: tournamentId, slot_number: slot,
        locked_by_player_id: player.id, expires_at: expiresAt, created_at: now(), updated_at: now(),
      });
    }
    return { handled: true, slots: slots.map(slot_number => ({ slot_number })) };
  });
});

export const bookPaidTournamentSlot = onCall(async req => {
  await requireMoneyFeaturesEnabled();
  const { email, uid } = requireAuth(req);
  const player = await myPlayer(email);
  if (player.status !== 'active' || (player.uid && player.uid !== uid)) {
    throw new HttpsError('permission-denied', 'An active player profile is required.');
  }

  const tournamentId = Number(req.data?.tournamentId);
  const slots: number[] = Array.isArray(req.data?.slotNumbers)
    ? req.data.slotNumbers.map((value: unknown) => Number(value))
    : [Number(req.data?.slotNumber)];
  const names: string[] = Array.isArray(req.data?.inGameNames)
    ? req.data.inGameNames.map((value: unknown) => String(value ?? '').trim().slice(0, 32))
    : [String(req.data?.inGameName || player.username || '').trim().slice(0, 32)];
  const teamIndexes: (number | null)[] = Array.isArray(req.data?.teamIndexes)
    ? req.data.teamIndexes.map((value: unknown) => value == null || value === '' ? null : Number(value))
    : [req.data?.teamIndex == null || req.data.teamIndex === '' ? null : Number(req.data.teamIndex)];
  const teamSlots: (string | null)[] = Array.isArray(req.data?.teamSlots)
    ? req.data.teamSlots.map((value: unknown) => value == null ? null : String(value).slice(0, 20))
    : [req.data?.teamSlot == null ? null : String(req.data.teamSlot).slice(0, 20)];
  const couponId = req.data?.couponId == null || req.data.couponId === '' ? null : Number(req.data.couponId);

  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0 || !slots.length || slots.length > 30
    || slots.some(slot => !Number.isSafeInteger(slot) || slot <= 0) || new Set(slots).size !== slots.length
    || names.length !== slots.length || names.some(name => name.length < 2)
    || teamIndexes.length !== slots.length || teamSlots.length !== slots.length
    || teamIndexes.some(index => index !== null && (!Number.isSafeInteger(index) || index < 0))
    || (couponId !== null && (!Number.isSafeInteger(couponId) || couponId <= 0))) {
    throw new HttpsError('invalid-argument', 'Select valid slots and enter an in-game name for each slot.');
  }

  const tournamentRef = db.doc(`public_tournaments/${tournamentId}`);
  const profileRef = db.doc(`player_profiles/${player.id}`);
  const wallet = walletRef(player.id);
  const registrationRefs = slots.map(slot => db.doc(`registrations/${tournamentId}_${slot}`));
  const lockRefs = slots.map(slot => db.doc(`slot_locks/${tournamentId}_${slot}`));
  const membershipRef = db.doc(`tournament_player_entries/${tournamentId}_${player.id}`);
  const couponRef = couponId === null ? null : db.doc(`pass_coupons/${couponId}`);
  const activeSubsQuery = db.collection('arena_pass_subscriptions').where('player_id', '==', player.id);
  const eco = await getEconomy();

  return db.runTransaction(async tx => {
    const [tournamentSnap, profileSnap, walletSnap, membershipSnap, ...slotSnaps] = await Promise.all([
      tx.get(tournamentRef), tx.get(profileRef), tx.get(wallet), tx.get(membershipRef),
      ...registrationRefs.map(ref => tx.get(ref)), ...lockRefs.map(ref => tx.get(ref)),
    ]);
    if (!tournamentSnap.exists) throw new HttpsError('not-found', 'Tournament not found.');
    if (!profileSnap.exists || profileSnap.data()?.status !== 'active') {
      throw new HttpsError('permission-denied', 'Player account is not active.');
    }
    const tournament = tournamentSnap.data() as any;
    const fee = round2(Number(tournament.entry_fee || 0));
    const capacity = Number(tournament.max_participants || 0);
    if (!['upcoming', 'live'].includes(String(tournament.status))) {
      throw new HttpsError('failed-precondition', 'Tournament is not open for booking.');
    }
    if (!(fee > 0) || Number(tournament.entry_coins || 0) !== 0 || tournament.is_sunday_special === true) {
      throw new HttpsError('failed-precondition', 'This booking path supports wallet-paid tournaments only.');
    }
    if (!Number.isSafeInteger(capacity) || capacity < 1 || slots.some(slot => slot > capacity)) {
      throw new HttpsError('invalid-argument', 'A selected slot is outside tournament capacity.');
    }
    const registrationSnaps = slotSnaps.slice(0, slots.length);
    const lockSnaps = slotSnaps.slice(slots.length);
    if (membershipSnap.exists) {
      const alreadyOwned = registrationSnaps.every((snap, index) =>
        snap.exists && Number(snap.data()?.player_id) === Number(player.id)
          && Number(snap.data()?.slot_number) === slots[index]);
      if (alreadyOwned) return { success: true, duplicate: true, registration_ids: registrationSnaps.map(snap => snap.data()?.id) };
      throw new HttpsError('already-exists', 'You have already joined this tournament. Contact support if a previous booking looks incomplete.');
    }
    if (registrationSnaps.some(snap => snap.exists)) {
      throw new HttpsError('already-exists', 'One or more selected slots have already been booked.');
    }

    const subscriptionsSnap = await tx.get(activeSubsQuery);
    const activeSubscription = subscriptionsSnap.docs
      .map(doc => ({ id: doc.id, data: doc.data() as any }))
      .filter(item => item.data.status === 'active'
        && (!item.data.current_period_end || new Date(item.data.current_period_end).getTime() > Date.now()))
      .sort((a, b) => String(b.data.created_at || '').localeCompare(String(a.data.created_at || '')))[0] ?? null;
    const modeId = Number(tournament.mode_id || 0);
    const modeSnap = modeId > 0 ? await tx.get(db.doc(`game_modes/${modeId}`)) : null;
    const planSnap = activeSubscription
      ? await tx.get(db.doc(`arena_pass_plans/${activeSubscription.data.plan_id}`)) : null;
    const plan = planSnap?.exists ? planSnap.data() as any : null;
    const tierKey = activeSubscription ? String(plan?.tier_key || 'normal') : 'normal';
    const category = String(tournament.category || 'open').toLowerCase();
    const modeName = String(modeSnap?.data()?.name || '').toLowerCase();
    const teamSize = Math.max(1, Number(tournament.team_size_override || modeSnap?.data()?.team_size || 1));
    const labels = ['A', 'B', 'C', 'D'];
    for (let i = 0; i < slots.length; i++) {
      const expectedTeamIndex = teamSize > 1 ? Math.floor((slots[i] - 1) / teamSize) + 1 : null;
      const offset = (slots[i] - 1) % teamSize;
      const expectedTeamSlot = teamSize > 1 ? (labels[offset] ?? String(offset + 1)) : null;
      if (teamIndexes[i] !== expectedTeamIndex || teamSlots[i] !== expectedTeamSlot) {
        throw new HttpsError('invalid-argument', 'The selected team and seat information does not match the slot.');
      }
    }
    if (tournament.arena_pass_eligible === true && !activeSubscription) {
      throw new HttpsError('permission-denied', 'An active Arena Pass membership is required for this tournament.');
    }
    if (category === 'premium' && tierKey === 'normal') {
      throw new HttpsError('permission-denied', 'This tournament requires an active Arena Pass membership.');
    }
    if (category === 'challenger'
      && (!(modeName.includes('clash squad') || modeName.includes('lone wolf')) || !['pro', 'elite'].includes(tierKey))) {
      throw new HttpsError('permission-denied', 'This Challenger tournament requires Pro or Elite membership and an eligible game mode.');
    }
    if (category === 'elite' && tierKey !== 'elite') {
      throw new HttpsError('permission-denied', 'This tournament is for Elite members only.');
    }
    if (category === 'creator' && profileSnap.data()?.is_approved_creator !== true) {
      throw new HttpsError('permission-denied', 'This tournament is for approved creators only.');
    }

    let couponSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    let discount = 0;
    if (couponRef) {
      if (!tournament.arena_pass_eligible || !activeSubscription || !planSnap?.exists) {
        throw new HttpsError('failed-precondition', 'Arena Pass coupons can only be used by active members in eligible tournaments.');
      }
      couponSnap = await tx.get(couponRef);
      const coupon = couponSnap.data() as any;
      const couponExpiry = coupon?.expires_at?.toDate ? coupon.expires_at.toDate().getTime() : new Date(coupon?.expires_at || 0).getTime();
      if (!couponSnap.exists || Number(coupon?.player_id) !== Number(player.id)
        || coupon?.status !== 'available' || !Number.isFinite(couponExpiry) || couponExpiry <= Date.now()) {
        throw new HttpsError('failed-precondition', 'This Arena Pass coupon is no longer available.');
      }
      const monthlyAllowance = Number(plan?.discounted_entries_per_month || 0);
      if (!Number.isInteger(monthlyAllowance) || monthlyAllowance < 1) {
        throw new HttpsError('failed-precondition', 'Your Arena Pass tier does not include discounted entries.');
      }
      const usageSnap = await tx.get(
        db.collection('arena_pass_discounted_entries').where('subscription_id', '==', activeSubscription.data.id),
      );
      const monthKey = new Date().toISOString().slice(0, 7);
      const usedCount = usageSnap.docs.filter(doc => {
        const value = doc.data().used_at;
        const date = value?.toDate ? value.toDate() : new Date(value);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 7) === monthKey;
      }).length;
      if (usedCount >= monthlyAllowance) {
        throw new HttpsError('failed-precondition', 'You have used all discounted entries for this month.');
      }
      discount = Math.min(round2(Number(coupon?.value || 0)), round2(fee * slots.length));
      if (discount <= 0) throw new HttpsError('failed-precondition', 'This coupon has no usable value.');
    }

    let discountRemaining = discount;
    const amounts: number[] = slots.map(() => {
      const applied = Math.min(fee, discountRemaining);
      discountRemaining = round2(discountRemaining - applied);
      return round2(fee - applied);
    });
    const totalAmount = round2(amounts.reduce((sum, amount) => sum + amount, 0));
    let buckets = readBuckets(walletSnap.data());
    const registrationIds: number[] = [];
    const timestamp = now();

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i], lockSnap = lockSnaps[i];
      if (!lockSnap.exists) throw new HttpsError('deadline-exceeded', 'One or more slot holds expired. Select the slots again.');
      const lock = lockSnap.data() as any;
      if (String(lock.locked_by_player_id) !== String(player.id)) {
        throw new HttpsError('already-exists', 'One or more selected slots are held by another player.');
      }
      const lockExpiry = lock.expires_at?.toDate ? lock.expires_at.toDate().getTime() : new Date(lock.expires_at || 0).getTime();
      if (!Number.isFinite(lockExpiry) || lockExpiry <= Date.now()) {
        throw new HttpsError('deadline-exceeded', 'One or more slot holds expired. Select the slots again.');
      }
      const registrationId = newId();
      registrationIds.push(registrationId);
      if (amounts[i] > 0) {
        buckets = debitForEntryInTx(tx, player.id, amounts[i], buckets, eco, tournamentId, `${tournamentId}_${slot}`);
      }
      tx.create(registrationRefs[i], {
        id: registrationId, tournament_id: tournamentId, player_id: player.id, slot_number: slot,
        team_index: teamIndexes[i], team_slot: teamSlots[i], in_game_name: names[i],
        booked_by_player_id: player.id, amount_paid: amounts[i], payment_method: 'wallet',
        registered_at: timestamp, created_at: timestamp, updated_at: timestamp, refund_status: 'not_refunded',
      });
      tx.delete(lockRefs[i]);
    }
    tx.create(membershipRef, {
      id: `${tournamentId}_${player.id}`, tournament_id: tournamentId,
      player_id: player.id, registration_ids: registrationIds,
      registration_refs: slots.map(slot => `${tournamentId}_${slot}`), slot_numbers: slots, created_at: timestamp,
    });
    tx.set(db.doc(`tournament_room_access/${tournamentId}_${uid}`), {
      id: `${tournamentId}_${uid}`, tournament_id: tournamentId, player_id: player.id,
      player_uid: uid, registration_id: `${tournamentId}_${slots[0]}`,
    });
    if (couponRef && couponSnap && activeSubscription) {
      tx.update(couponRef, { status: 'used', used_at: timestamp, used_tournament_id: tournamentId });
      const redemptionId = newId();
      tx.create(db.doc(`coupon_redemptions/${redemptionId}`), {
        id: redemptionId, coupon_id: couponId, player_id: player.id,
        tournament_id: tournamentId, discount_amount: discount, created_at: timestamp,
      });
      const usageId = newId();
      tx.create(db.doc(`arena_pass_discounted_entries/${usageId}`), {
        id: usageId, player_id: player.id, subscription_id: activeSubscription.data.id,
        tournament_id: tournamentId, registration_id: registrationIds[0], used_at: timestamp, created_at: timestamp,
      });
    }
    notifyInTx(tx, player.id, 'Tournament booking confirmed',
      totalAmount > 0
        ? `₹${totalAmount} entry fee deducted from your wallet for ${slots.length} slot(s).`
        : `Your ${slots.length} slot(s) were booked using your Arena Pass coupon.`,
      'success');
    return { success: true, registration_ids: registrationIds, amount_deducted: totalAmount, coupon_discount: discount };
  });
});

// Store verified admin-entered match results and distribute approved prize
// amounts atomically. Prize credits go only to the winnings bucket, and the
// tournament prize-pool ceiling is enforced across all completed matches.
export const saveMatchResultsAndAwards = onCall(async req => {
  const { email } = await requireAnyPermission(req, ['tournaments']);
  const tournamentId = Number(req.data?.tournamentId);
  const matchId = Number(req.data?.matchId);
  const playerIds: number[] = Array.isArray(req.data?.playerIds) ? req.data.playerIds.map(Number) : [];
  const ranks: number[] = Array.isArray(req.data?.rankPositions) ? req.data.rankPositions.map(Number) : [];
  const kills: number[] = Array.isArray(req.data?.kills) ? req.data.kills.map(Number) : [];
  const killAmounts: number[] = Array.isArray(req.data?.killAmounts) ? req.data.killAmounts.map(Number) : [];
  const rankPrizes: number[] = Array.isArray(req.data?.rankPrizeAmounts) ? req.data.rankPrizeAmounts.map(Number) : [];
  const count = playerIds.length;
  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0 || !Number.isSafeInteger(matchId) || matchId <= 0
    || count < 1 || count > 80 || [ranks, kills, killAmounts, rankPrizes].some(values => values.length !== count)
    || new Set(playerIds).size !== count
    || playerIds.some(id => !Number.isSafeInteger(id) || id <= 0)
    || ranks.some(value => !Number.isInteger(value) || value <= 0)
    || new Set(ranks).size !== count
    || kills.some(value => !Number.isInteger(value) || value < 0)
    || killAmounts.some(value => !Number.isFinite(value) || value < 0)
    || rankPrizes.some(value => !Number.isFinite(value) || value < 0)) {
    throw new HttpsError('invalid-argument', 'Match results or prize amounts are incomplete or invalid.');
  }
  const winnerIndex = ranks.findIndex(rank => rank === 1);
  if (winnerIndex < 0) throw new HttpsError('invalid-argument', 'Assign rank 1 to the match winner.');
  const payouts = playerIds.map((_, i) => round2(killAmounts[i] + rankPrizes[i]));
  const payoutTotal = round2(payouts.reduce((sum, amount) => sum + amount, 0));
  const tournamentRef = db.doc(`public_tournaments/${tournamentId}`);
  const matchRef = db.doc(`matches/${matchId}`);
  const registrationsQuery = db.collection('registrations').where('tournament_id', '==', tournamentId);
  const oldResultsQuery = db.collection('match_results').where('match_id', '==', matchId);
  const priorPrizeQuery = db.collection('wallet_transactions').where('tournament_id', '==', tournamentId);
  const profileRefs = playerIds.map(id => db.doc(`player_profiles/${id}`));

  return db.runTransaction(async tx => {
    const [tournamentSnap, matchSnap, registrationsSnap, oldResultsSnap, priorPrizesSnap,
      ...profileSnaps] = await Promise.all([
      tx.get(tournamentRef), tx.get(matchRef), tx.get(registrationsQuery),
      tx.get(oldResultsQuery), tx.get(priorPrizeQuery),
      ...profileRefs.map(ref => tx.get(ref)),
    ]);
    if (!tournamentSnap.exists || !matchSnap.exists || Number(matchSnap.data()?.tournament_id) !== tournamentId) {
      throw new HttpsError('not-found', 'Tournament or match not found.');
    }
    if (matchSnap.data()?.status === 'completed') throw new HttpsError('already-exists', 'This match is already completed.');
    const registrations = registrationsSnap.docs.map(doc => doc.data() as any);
    const registeredPlayers = new Set(registrations.map(row => Number(row.player_id)));
    if (playerIds.some(id => !registeredPlayers.has(id))) {
      throw new HttpsError('permission-denied', 'Every player must be registered for this tournament.');
    }
    const profiles = profileSnaps;
    if (profiles.some(snap => !snap.exists)) throw new HttpsError('failed-precondition', 'A player profile was not found.');
    const prizePool = round2(Number((tournamentSnap.data() as any)?.prize_pool || 0));
    const existingPrizes = priorPrizesSnap.docs
      .map(doc => doc.data() as any)
      .filter(row => row.type === 'prize' && row.status === 'approved');
    if (existingPrizes.some(row => Number(row.match_id) === matchId)) {
      throw new HttpsError('already-exists', 'A prize award already exists for this match. Contact support before editing results.');
    }
    const previouslyAwarded = round2(existingPrizes.reduce((sum, row) => sum + Number(row.amount || 0), 0));
    if (payoutTotal > 0 && (prizePool <= 0 || round2(previouslyAwarded + payoutTotal) > prizePool)) {
      throw new HttpsError('failed-precondition', 'The requested prizes exceed the remaining tournament prize pool.');
    }

    const winnerId = playerIds[winnerIndex];
    const match = matchSnap.data() as any;
    const playerA = Number(match.player_a_id || 0);
    const playerB = Number(match.player_b_id || 0);
    const statIds = [...new Set([playerA, playerB].filter(id => Number.isSafeInteger(id) && id > 0))];
    const statRefs = statIds.map(id => db.doc(`player_profiles/${id}`));
    const statSnaps = await Promise.all(statRefs.map(ref => tx.get(ref)));
    if (statSnaps.some(snap => !snap.exists)) throw new HttpsError('failed-precondition', 'A player in this match no longer exists.');

    const registrationByPlayer = new Map(registrations.map(row => [Number(row.player_id), row]));
    const payoutRecipients = playerIds.map(playerId =>
      Number(registrationByPlayer.get(playerId)?.booked_by_player_id || playerId));
    const payoutTotals = new Map<number, number>();
    payouts.forEach((amount, index) => {
      if (amount > 0) {
        const recipientId = payoutRecipients[index];
        payoutTotals.set(recipientId, round2((payoutTotals.get(recipientId) || 0) + amount));
      }
    });
    const walletRecipientIds = [...payoutTotals.keys()];
    const walletRefs = walletRecipientIds.map(id => walletRef(id));
    // Resolve booker wallets inside this transaction before any writes. This
    // matches the admin UI label "payout → booker" for multi-slot bookings.
    const walletSnaps = await Promise.all(walletRefs.map(ref => tx.get(ref)));
    const walletByPlayer = new Map<number, any>();
    walletRecipientIds.forEach((id, index) => walletByPlayer.set(id, walletSnaps[index]));
    for (const recipientId of walletRecipientIds) {
      const profile = await tx.get(db.doc(`player_profiles/${recipientId}`));
      if (!profile.exists) throw new HttpsError('failed-precondition', 'A prize recipient profile was not found.');
    }
    const timestamp = now();
    const entries = playerIds.map((playerId, i) => ({
      id: newId(), match_id: matchId, tournament_id: tournamentId, player_id: playerId,
      rank_position: ranks[i], kills: kills[i], kill_amount: round2(killAmounts[i]),
      rank_prize_amount: round2(rankPrizes[i]), total_payout: payouts[i],
      payout_player_id: payoutRecipients[i],
      created_at: timestamp, updated_at: timestamp,
    }));

    // Match statistics
    statSnaps.forEach((snap, index) => {
      const data = snap.data() as any;
      const id = statIds[index];
      const winDelta = id === winnerId ? 1 : 0;
      tx.update(statRefs[index], {
        total_matches: Math.max(0, Number(data.total_matches || 0) + 1),
        total_wins: Math.max(0, Number(data.total_wins || 0) + winDelta),
        points: Math.max(0, Number(data.points || 0) + winDelta * 10),
        updated_at: timestamp,
      });
    });

    // Credit each booker's winnings bucket once with the combined payout for
    // all registered slots they booked. Every individual award still has its
    // own ledger row linked to the actual competing player.
    for (const [recipientId, total] of payoutTotals) {
      const walletSnap = walletByPlayer.get(recipientId);
      if (!walletSnap?.exists) throw new HttpsError('failed-precondition', 'A prize recipient wallet is not initialized.');
      const buckets = readBuckets(walletSnap.data());
      tx.set(walletRef(recipientId), { winnings: round2(buckets.winnings + total), updated_at: timestamp }, { merge: true });
      notifyInTx(tx, recipientId, 'Tournament prize credited',
        `₹${total.toFixed(2)} has been added to your winnings balance.`, 'success');
    }
    for (let i = 0; i < playerIds.length; i++) {
      const payout = payouts[i];
      if (payout <= 0) continue;
      const participantId = playerIds[i];
      const recipientId = payoutRecipients[i];
      const ledgerId = newId();
      tx.create(db.doc(`wallet_transactions/${ledgerId}`), {
        id: ledgerId, player_id: recipientId, participant_player_id: participantId,
        type: 'prize', amount: payout, status: 'approved', bucket: 'winnings',
        tournament_id: tournamentId, match_id: matchId,
        reference_note: `Tournament prize · Match ${matchId} · Rank ${ranks[i]} (player ${participantId})`,
        created_at: timestamp, updated_at: timestamp,
      });
    }

    oldResultsSnap.docs.forEach(doc => tx.delete(doc.ref));
    entries.forEach(entry => tx.create(db.doc(`match_results/${entry.id}`), entry));
    tx.update(matchRef, { winner_id: winnerId, status: 'completed', updated_at: timestamp });
    return entries;
  });
});

// Admin cancellation closes booking first, then issues one idempotent refund
// per paid registration. Each player's wallet + refund ledger + registration
// status are committed together in a single Firestore transaction.
export const cancelTournamentAndRefund = onCall(async req => {
  const { email } = requireAdmin(req);
  const tournamentId = Number(req.data?.tournamentId);
  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0) {
    throw new HttpsError('invalid-argument', 'Invalid tournament.');
  }
  const legacyRef = db.doc(`tournaments/${tournamentId}`);
  const publicRef = db.doc(`public_tournaments/${tournamentId}`);
  let tournamentData: any = null;

  await db.runTransaction(async tx => {
    const [legacy, published] = await Promise.all([tx.get(legacyRef), tx.get(publicRef)]);
    if (!legacy.exists && !published.exists) throw new HttpsError('not-found', 'Tournament not found.');
    tournamentData = (published.data() || legacy.data()) as any;
    const stamp = now();
    if (tournamentData.status !== 'cancelled') {
      if (legacy.exists) tx.update(legacyRef, { status: 'cancelled', updated_at: stamp });
      if (published.exists) tx.update(publicRef, { status: 'cancelled', updated_at: stamp });
    }
    // Keep a safe public cancellation record even when the source tournament
    // existed only in the legacy collection or an earlier cancellation stopped midway.
    if (!published.exists && legacy.exists) {
      const source = legacy.data() as any;
      const fields = [
        'id', 'game_id', 'mode_id', 'title', 'description', 'entry_fee', 'entry_coins',
        'prize_pool', 'max_participants', 'rules', 'banner_url', 'start_time', 'end_time',
        'is_featured', 'is_sunday_special', 'team_size_override', 'category', 'created_at',
        'updated_at', 'arena_pass_eligible', 'arena_pass_early_access', 'registered_count',
      ];
      const safe = Object.fromEntries(fields.filter(key => source[key] !== undefined).map(key => [key, source[key]]));
      tx.set(publicRef, { ...safe, id: tournamentId, status: 'cancelled', updated_at: stamp });
    }
  });

  const registrations = await db.collection('registrations')
    .where('tournament_id', '==', tournamentId).get();
  const [walletLedger, coinLedger] = await Promise.all([
    db.collection('wallet_transactions').where('tournament_id', '==', tournamentId).get(),
    db.collection('coin_transactions').where('tournament_id', '==', tournamentId).get(),
  ]);
  const usedWalletEntries = new Set<string>();
  const usedCoinEntries = new Set<string>();
  const expectedCoins = Math.max(0, Number(tournamentData?.entry_coins || 0));
  let refunded = 0;
  let skipped = 0;

  for (const row of registrations.docs) {
    const registration = row.data() as any;
    const playerId = Number(registration.player_id);
    const cashAmount = round2(Number(registration.amount_paid || 0));
    if (!Number.isSafeInteger(playerId) || playerId <= 0) {
      throw new HttpsError('failed-precondition', `Registration ${row.id} has an invalid player reference; refund requires admin review.`);
    }
    if (cashAmount <= 0 && expectedCoins <= 0) { skipped++; continue; }

    const walletCandidates = walletLedger.docs.filter(doc => {
      const data = doc.data() as any;
      return data.type === 'entry_fee' && Number(data.player_id) === playerId && !usedWalletEntries.has(doc.id);
    });
    const walletEntry = cashAmount > 0
      ? walletCandidates.find(doc => String((doc.data() as any).registration_id || '') === row.id)
        || walletCandidates.find(doc => Math.abs(round2(Number((doc.data() as any).amount || 0)) - cashAmount) <= 0.01)
      : null;
    if (cashAmount > 0 && !walletEntry) {
      throw new HttpsError('failed-precondition',
        `Cannot safely refund registration ${row.id}: matching wallet entry record is missing.`);
    }

    const coinCandidates = coinLedger.docs.filter(doc => {
      const data = doc.data() as any;
      return data.type === 'entry_spend' && Number(data.player_id) === playerId
        && Number(data.amount) < 0 && !usedCoinEntries.has(doc.id);
    });
    const coinEntry = expectedCoins > 0
      ? coinCandidates.find(doc => String((doc.data() as any).registration_id || '') === row.id)
        || coinCandidates.find(doc => Math.abs(Math.abs(Number((doc.data() as any).amount)) - expectedCoins) <= 0.001)
      : null;
    if (expectedCoins > 0 && !coinEntry) {
      throw new HttpsError('failed-precondition',
        `Cannot safely refund registration ${row.id}: matching coin-entry record is missing.`);
    }
    if (walletEntry) usedWalletEntries.add(walletEntry.id);
    if (coinEntry) usedCoinEntries.add(coinEntry.id);

    const refundId = `cancel_refund_${tournamentId}_${row.id}`;
    const refundRef = db.doc(`wallet_transactions/${refundId}`);
    const coinRefundId = `cancel_coin_refund_${tournamentId}_${row.id}`;
    const coinRefundRef = db.doc(`coin_transactions/${coinRefundId}`);
    const wallet = walletRef(playerId);
    const didRefund = await db.runTransaction(async tx => {
      const [tournamentSnap, registrationSnap, walletSnap, refundSnap, coinRefundSnap,
        entrySnap, coinEntrySnap] = await Promise.all([
        tx.get(publicRef), tx.get(row.ref), tx.get(wallet), tx.get(refundRef), tx.get(coinRefundRef),
        walletEntry ? tx.get(walletEntry.ref) : Promise.resolve(null),
        coinEntry ? tx.get(coinEntry.ref) : Promise.resolve(null),
      ]);
      if (!tournamentSnap.exists || tournamentSnap.data()?.status !== 'cancelled') {
        throw new HttpsError('failed-precondition', 'Tournament cancellation is not confirmed.');
      }
      if (!registrationSnap.exists) return false;
      const currentReg = registrationSnap.data() as any;
      if (currentReg.refund_status === 'refunded') return false;
      if (refundSnap.exists || coinRefundSnap.exists) {
        throw new HttpsError('failed-precondition', 'A partial refund record already exists. Ask the administrator to review this registration.');
      }

      let restored: any = null;
      let split: any = null;
      if (cashAmount > 0) {
        if (!entrySnap?.exists) throw new HttpsError('failed-precondition', 'Original wallet entry is missing.');
        const entry = entrySnap.data() as any;
        split = entry.split;
        if (!split || !Number.isFinite(Number(split.deposit)) || !Number.isFinite(Number(split.bonus))
          || !Number.isFinite(Number(split.winnings))) {
          throw new HttpsError('failed-precondition', 'Original wallet split is unavailable; refund requires admin review.');
        }
        if (Math.abs(round2(Number(entry.amount)) - cashAmount) > 0.01) {
          throw new HttpsError('failed-precondition', 'Entry fee does not match the registration amount.');
        }
        const current = readBuckets(walletSnap.data());
        restored = {
          deposit: round2(current.deposit + Number(split.deposit)),
          bonus: round2(current.bonus + Number(split.bonus)),
          winnings: round2(current.winnings + Number(split.winnings)),
        };
        const timestamp = now();
        tx.set(wallet, { ...restored, updated_at: timestamp }, { merge: true });
        tx.create(refundRef, {
          id: refundId, player_id: playerId, type: 'entry_fee_refund', amount: cashAmount,
          status: 'approved', bucket: null, split: {
            deposit: Number(split.deposit), bonus: Number(split.bonus), winnings: Number(split.winnings),
          }, tournament_id: tournamentId, registration_id: row.id,
          reference_note: 'Automatic wallet refund: admin cancelled tournament',
          original_entry_transaction_id: entry.id, created_at: timestamp, updated_at: timestamp,
        });
      }

      let coinsRefunded = 0;
      if (expectedCoins > 0) {
        if (!coinEntrySnap?.exists) throw new HttpsError('failed-precondition', 'Original coin-entry record is missing.');
        const coinEntryData = coinEntrySnap.data() as any;
        coinsRefunded = Math.abs(Number(coinEntryData.amount));
        if (!Number.isFinite(coinsRefunded) || coinsRefunded <= 0
          || Math.abs(coinsRefunded - expectedCoins) > 0.001) {
          throw new HttpsError('failed-precondition', 'Coin entry amount does not match this tournament.');
        }
        const timestamp = now();
        tx.create(coinRefundRef, {
          id: coinRefundId, player_id: playerId, type: 'entry_spend_refund', amount: coinsRefunded,
          tournament_id: tournamentId, registration_id: row.id,
          reference_note: 'Automatic coin refund: admin cancelled tournament',
          original_entry_transaction_id: coinEntryData.id, expires_at: coinEntryData.expires_at || null,
          created_at: timestamp, updated_at: timestamp,
        });
      }

      const timestamp = now();
      tx.update(row.ref, {
        refund_status: 'refunded', refund_transaction_id: cashAmount > 0 ? refundId : null,
        coin_refund_transaction_id: coinsRefunded > 0 ? coinRefundId : null,
        refunded_at: timestamp, updated_at: timestamp,
      });
      const refundText = [
        cashAmount > 0 ? `₹${cashAmount}` : '',
        coinsRefunded > 0 ? `${coinsRefunded} coins` : '',
      ].filter(Boolean).join(' and ');
      notifyInTx(tx, playerId, 'Tournament cancelled — entry refunded',
        `${refundText} has been returned to your Arena League account.`, 'success');
      return true;
    });
    if (didRefund) refunded++; else skipped++;
  }

  return { success: true, tournament_id: tournamentId, refunded, skipped, cancelled_by: email };
});

/** Reserve all free/Sunday-special slots using a protected system placeholder player. */
export const reserveAllTournamentSlots = onCall(async req => {
  await requireAnyPermission(req, ['tournaments', 'tournament_schedules']);
  const tournamentId = Number(req.data?.tournamentId);
  const slots: number[] = Array.isArray(req.data?.slotNumbers)
    ? req.data.slotNumbers.map((value: unknown) => Number(value)) : [];
  const teamIndexes: (number | null)[] = Array.isArray(req.data?.teamIndexes)
    ? req.data.teamIndexes.map((value: unknown) => value == null ? null : Number(value)) : [];
  const teamSlots: (string | null)[] = Array.isArray(req.data?.teamSlots)
    ? req.data.teamSlots.map((value: unknown) => value == null ? null : String(value).slice(0, 8)) : [];
  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0 || !slots.length || slots.length > 400
    || new Set(slots).size !== slots.length
    || slots.some(slot => !Number.isSafeInteger(slot) || slot <= 0)
    || teamIndexes.length !== slots.length || teamSlots.length !== slots.length
    || teamIndexes.some(index => index !== null && (!Number.isSafeInteger(index) || index < 1))
    || teamSlots.some(slot => slot !== null && !/^(?:[A-D]|[1-9][0-9]{0,2})$/.test(slot))) {
    throw new HttpsError('invalid-argument', 'Invalid reserved slot list.');
  }

  const publicRef = db.doc(`public_tournaments/${tournamentId}`);
  const legacyRef = db.doc(`tournaments/${tournamentId}`);
  const reservedEmail = 'system-reserved@arenaleague.internal';
  const existingPlayer = await db.collection('player_profiles').where('user_email', '==', reservedEmail).limit(1).get();
  const reservedId = existingPlayer.empty ? 9007199254740000 : Number(existingPlayer.docs[0].data().id);
  if (!Number.isSafeInteger(reservedId) || reservedId <= 0) {
    throw new HttpsError('failed-precondition', 'The system reserved-player record is invalid.');
  }
  const reservedRef = db.doc(`player_profiles/${reservedId}`);
  const registrationRefs = slots.map(slot => db.doc(`registrations/${tournamentId}_${slot}`));
  const timestamp = now();

  return db.runTransaction(async tx => {
    const [published, legacy, reservedPlayer, ...registrations] = await Promise.all([
      tx.get(publicRef), tx.get(legacyRef), tx.get(reservedRef),
      ...registrationRefs.map(ref => tx.get(ref)),
    ]);
    if (!published.exists && !legacy.exists) throw new HttpsError('not-found', 'Tournament not found.');
    const tournament = (published.data() || legacy.data()) as any;
    const capacity = Number(tournament.max_participants || 0);
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 400
      || slots.length !== capacity || new Set(slots).size !== capacity
      || slots.some(slot => slot > capacity)) {
      throw new HttpsError('invalid-argument', 'Reserved slots must cover the tournament capacity exactly.');
    }
    if (!['upcoming', 'live'].includes(String(tournament.status))) {
      throw new HttpsError('failed-precondition', 'Only upcoming or live tournaments can reserve slots.');
    }
    if (Number(tournament.entry_fee || 0) > 0 || Number(tournament.entry_coins || 0) > 0) {
      throw new HttpsError('failed-precondition', 'Paid tournaments cannot be system-reserved.');
    }
    if (reservedPlayer.exists && reservedPlayer.data()?.user_email !== reservedEmail) {
      throw new HttpsError('already-exists', 'Reserved-player ID collision.');
    }
    if (!reservedPlayer.exists) {
      tx.create(reservedRef, {
        id: reservedId, user_email: reservedEmail, username: 'Reserved Slots', status: 'active',
        total_wins: 0, total_matches: 0, points: 0, referral_code: 'SYSTEM-RESERVED',
        created_at: timestamp, updated_at: timestamp,
      });
    }

    let reserved = 0;
    let alreadyTaken = 0;
    for (let i = 0; i < slots.length; i++) {
      if (registrations[i].exists) { alreadyTaken++; continue; }
      const slot = slots[i];
      const registrationId = `${tournamentId}_${slot}`;
      tx.create(registrationRefs[i], {
        id: registrationId, tournament_id: tournamentId, player_id: reservedId,
        slot_number: slot, team_index: teamIndexes[i], team_slot: teamSlots[i],
        in_game_name: 'Reserved', booked_by_player_id: reservedId, amount_paid: 0,
        payment_method: 'system_reserved', registered_at: timestamp,
        created_at: timestamp, updated_at: timestamp, refund_status: 'not_refunded',
      });
      reserved++;
    }
    if (published.exists) tx.update(publicRef, { registered_count: capacity, updated_at: timestamp });
    if (legacy.exists) tx.update(legacyRef, { registered_count: capacity, updated_at: timestamp });
    return { success: true, reserved, already_taken: alreadyTaken, capacity };
  });
});
