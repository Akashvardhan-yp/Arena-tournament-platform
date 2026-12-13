import { onCall } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import {
  db, HttpsError, now, newId, round2, requireAuth, requireAdmin, myPlayer,
  walletRef, readBuckets, debitForEntryInTx, notifyInTx, getEconomy,
} from './common';

// Paid tournament entries are settled only on the server. The deterministic
// player/tournament membership document makes retries idempotent.

/** Server-side five-minute holds for paid tournament slots (client rules only permit free holds). */
export const holdPaidTournamentSlots = onCall(async req => {
  const { email, uid } = requireAuth(req);
  const player = await myPlayer(email);
  if (player.status !== 'active' || (player.uid && player.uid !== uid)) {
    throw new HttpsError('permission-denied', 'An active player profile is required.');
  }
  const tournamentId = Number(req.data?.tournamentId);
  const slots = Array.isArray(req.data?.slotNumbers)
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
    if (!tournamentSnap.exists()) throw new HttpsError('not-found', 'Tournament not found.');
    const tournament = tournamentSnap.data() as any;
    if (Number(tournament.entry_fee || 0) <= 0 || Number(tournament.entry_coins || 0) !== 0
      || tournament.is_sunday_special === true) return { handled: false };
    if (!['upcoming', 'live'].includes(String(tournament.status))) {
      throw new HttpsError('failed-precondition', 'Tournament is not accepting bookings.');
    }
    if (!profileSnap.exists() || profileSnap.data()?.status !== 'active') {
      throw new HttpsError('permission-denied', 'Player account is not active.');
    }
    if (membershipSnap.exists()) throw new HttpsError('already-exists', 'You have already joined this tournament.');
    const capacity = Number(tournament.max_participants || 0);
    const registrationSnaps = slotSnaps.slice(0, slots.length);
    const lockSnaps = slotSnaps.slice(slots.length);
    const expiresAt = Timestamp.fromMillis(Date.now() + 5 * 60 * 1000);
    const held: number[] = [];
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i], registration = registrationSnaps[i], lock = lockSnaps[i];
      if (capacity < 1 || slot > capacity) continue;
      if (registration.exists()) continue;
      if (lock.exists()) {
        const old = lock.data() as any;
        const oldExpiry = old.expires_at?.toDate ? old.expires_at.toDate().getTime() : new Date(old.expires_at || 0).getTime();
        if (String(old.locked_by_player_id) !== String(player.id) && oldExpiry > Date.now()) continue;
      }
      tx.set(lockRefs[i], {
        id: `${tournamentId}_${slot}`, tournament_id: tournamentId, slot_number: slot,
        locked_by_player_id: player.id, expires_at: expiresAt, created_at: now(), updated_at: now(),
      });
      held.push(slot);
    }
    return { handled: true, slots: held.map(slot_number => ({ slot_number })) };
  });
});

export const bookPaidTournamentSlot = onCall(async req => {
  const { email, uid } = requireAuth(req);
  const player = await myPlayer(email);
  if (player.status !== 'active' || (player.uid && player.uid !== uid)) {
    throw new HttpsError('permission-denied', 'An active player profile is required.');
  }

  const tournamentId = Number(req.data?.tournamentId);
  const slotNumber = Number(req.data?.slotNumber);
  const inGameName = String(req.data?.inGameName || player.username || '').trim().slice(0, 32);
  const teamIndex = req.data?.teamIndex == null || req.data.teamIndex === '' ? null : Number(req.data.teamIndex);
  if (!Number.isSafeInteger(tournamentId) || tournamentId <= 0
    || !Number.isSafeInteger(slotNumber) || slotNumber <= 0
    || inGameName.length < 2
    || (teamIndex !== null && (!Number.isInteger(teamIndex) || teamIndex < 0))) {
    throw new HttpsError('invalid-argument', 'Enter a valid tournament, slot and in-game name.');
  }

  const tournamentRef = db.doc(`public_tournaments/${tournamentId}`);
  const profileRef = db.doc(`player_profiles/${player.id}`);
  const wallet = walletRef(player.id);
  const registrationRef = db.doc(`registrations/${tournamentId}_${slotNumber}`);
  const membershipRef = db.doc(`tournament_player_entries/${tournamentId}_${player.id}`);
  const lockRef = db.doc(`slot_locks/${tournamentId}_${slotNumber}`);
  const eco = await getEconomy();

  return db.runTransaction(async tx => {
    const [tournamentSnap, profileSnap, walletSnap, registrationSnap, membershipSnap, lockSnap] =
      await Promise.all([
        tx.get(tournamentRef), tx.get(profileRef), tx.get(wallet), tx.get(registrationRef),
        tx.get(membershipRef), tx.get(lockRef),
      ]);

    if (membershipSnap.exists() && registrationSnap.exists()) {
      return { success: true, duplicate: true, registration_id: registrationSnap.data()?.id };
    }
    if (membershipSnap.exists() || registrationSnap.exists()) {
      throw new HttpsError('already-exists', 'A booking record already exists. Contact support before retrying.');
    }
    if (!tournamentSnap.exists()) throw new HttpsError('not-found', 'Tournament not found.');
    if (!profileSnap.exists() || profileSnap.data()?.status !== 'active') {
      throw new HttpsError('permission-denied', 'Player account is not active.');
    }

    const tournament = tournamentSnap.data() as any;
    const fee = round2(Number(tournament.entry_fee || 0));
    const capacity = Number(tournament.max_participants || 0);
    if (!['upcoming', 'live'].includes(String(tournament.status))) {
      throw new HttpsError('failed-precondition', 'Tournament is not open for booking.');
    }
    if (!(fee > 0) || Number(tournament.entry_coins || 0) !== 0 || tournament.is_sunday_special === true) {
      throw new HttpsError('failed-precondition', 'This is not an eligible wallet-paid tournament.');
    }
    if (!Number.isSafeInteger(capacity) || capacity < 1 || slotNumber > capacity) {
      throw new HttpsError('invalid-argument', 'Selected slot is outside tournament capacity.');
    }
    if (lockSnap.exists()) {
      const lock = lockSnap.data() as any;
      if (String(lock.locked_by_player_id) !== String(player.id)) {
        throw new HttpsError('already-exists', 'This slot is currently held by another player.');
      }
      const expiry = lock.expires_at?.toDate ? lock.expires_at.toDate().getTime() : new Date(lock.expires_at || 0).getTime();
      if (!Number.isFinite(expiry) || expiry <= Date.now()) {
        throw new HttpsError('deadline-exceeded', 'Your slot hold expired. Select the slot again.');
      }
    }

    const buckets = readBuckets(walletSnap.data());
    debitForEntryInTx(tx, player.id, fee, buckets, eco, tournamentId);
    const id = newId();
    const timestamp = now();
    tx.create(registrationRef, {
      id, tournament_id: tournamentId, player_id: player.id, slot_number: slotNumber,
      team_index: teamIndex,
      team_slot: req.data?.teamSlot == null ? null : String(req.data.teamSlot).slice(0, 20),
      in_game_name: inGameName, booked_by_player_id: player.id, amount_paid: fee,
      payment_method: 'wallet', registered_at: timestamp, created_at: timestamp, updated_at: timestamp,
      refund_status: 'not_refunded',
    });
    tx.create(membershipRef, {
      id: `${tournamentId}_${player.id}`, tournament_id: tournamentId,
      player_id: player.id, registration_id: `${tournamentId}_${slotNumber}`,
      created_at: timestamp,
    });
    if (lockSnap.exists()) tx.delete(lockRef);
    tx.set(db.doc(`tournament_room_access/${tournamentId}_${uid}`), {
      id: `${tournamentId}_${uid}`, tournament_id: tournamentId, player_id: player.id,
      player_uid: uid, registration_id: `${tournamentId}_${slotNumber}`,
    });
    notifyInTx(tx, player.id, 'Tournament booking confirmed',
      `₹${fee} entry fee deducted from your wallet. Your slot is reserved.`, 'success');
    return { success: true, registration_id: id, amount_deducted: fee };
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

  await db.runTransaction(async tx => {
    const [legacy, published] = await Promise.all([tx.get(legacyRef), tx.get(publicRef)]);
    if (!legacy.exists && !published.exists) throw new HttpsError('not-found', 'Tournament not found.');
    const current = (published.data() || legacy.data()) as any;
    if (current.status !== 'cancelled') {
      const stamp = now();
      if (legacy.exists) tx.update(legacyRef, { status: 'cancelled', updated_at: stamp });
      if (published.exists) tx.update(publicRef, { status: 'cancelled', updated_at: stamp });
    }
  });

  const registrations = await db.collection('registrations')
    .where('tournament_id', '==', tournamentId).get();
  let refunded = 0;
  let skipped = 0;

  for (const row of registrations.docs) {
    const registration = row.data() as any;
    const playerId = Number(registration.player_id);
    const amount = round2(Number(registration.amount_paid || 0));
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || amount <= 0) { skipped++; continue; }

    const tournamentLedger = await db.collection('wallet_transactions')
      .where('tournament_id', '==', tournamentId).get();
    const matchingEntry = tournamentLedger.docs.find(doc => {
      const data = doc.data() as any;
      return data.type === 'entry_fee' && Number(data.player_id) === playerId;
    });
    if (!matchingEntry) {
      throw new HttpsError('failed-precondition',
        `Cannot safely refund registration ${row.id}: original wallet entry ledger is missing.`);
    }

    const entryRef = matchingEntry.ref;
    const refundId = `cancel_refund_${tournamentId}_${row.id}`;
    const refundRef = db.doc(`wallet_transactions/${refundId}`);
    const wallet = walletRef(playerId);
    const didRefund = await db.runTransaction(async tx => {
      const [tournamentSnap, registrationSnap, entrySnap, refundSnap, walletSnap] = await Promise.all([
        tx.get(publicRef), tx.get(row.ref), tx.get(entryRef), tx.get(refundRef), tx.get(wallet),
      ]);
      if (!tournamentSnap.exists() || tournamentSnap.data()?.status !== 'cancelled') {
        throw new HttpsError('failed-precondition', 'Tournament cancellation is not confirmed.');
      }
      if (!registrationSnap.exists()) return false;
      const currentReg = registrationSnap.data() as any;
      if (refundSnap.exists() || currentReg.refund_status === 'refunded') return false;
      if (!entrySnap.exists()) throw new HttpsError('failed-precondition', 'Original entry ledger is missing.');
      const entry = entrySnap.data() as any;
      const split = entry.split;
      if (!split || !Number.isFinite(Number(split.deposit)) || !Number.isFinite(Number(split.bonus))
        || !Number.isFinite(Number(split.winnings))) {
        throw new HttpsError('failed-precondition', 'Original wallet split is unavailable; refund requires admin review.');
      }
      if (Math.abs(round2(Number(entry.amount)) - amount) > 0.01) {
        throw new HttpsError('failed-precondition', 'Entry fee does not match the registration amount.');
      }
      const current = readBuckets(walletSnap.data());
      const restored = {
        deposit: round2(current.deposit + Number(split.deposit)),
        bonus: round2(current.bonus + Number(split.bonus)),
        winnings: round2(current.winnings + Number(split.winnings)),
      };
      const timestamp = now();
      tx.set(wallet, { ...restored, updated_at: timestamp }, { merge: true });
      tx.create(refundRef, {
        id: refundId, player_id: playerId, type: 'entry_fee_refund', amount,
        status: 'approved', bucket: null, split: {
          deposit: Number(split.deposit), bonus: Number(split.bonus), winnings: Number(split.winnings),
        }, tournament_id: tournamentId, reference_note: 'Automatic wallet refund: admin cancelled tournament',
        original_entry_transaction_id: entry.id, created_at: timestamp, updated_at: timestamp,
      });
      tx.update(row.ref, { refund_status: 'refunded', refund_transaction_id: refundId, refunded_at: timestamp, updated_at: timestamp });
      notifyInTx(tx, playerId, 'Tournament cancelled — wallet refunded',
        `₹${amount} entry fee has been returned to your Arena League wallet.`, 'success');
      return true;
    });
    if (didRefund) refunded++; else skipped++;
  }

  return { success: true, tournament_id: tournamentId, refunded, skipped, cancelled_by: email };
});
