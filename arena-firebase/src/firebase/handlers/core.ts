import { orderBy, where, limit, runTransaction, collection, query, Timestamp, getDocs, serverTimestamp } from 'firebase/firestore';
import { rows, one, put, patch, remove, newId, db, doc, setDoc, getDoc } from '../db';
import type { Ctx, Handler } from './index';

const adminOnly = (c: Ctx) => { if (!c.isAdmin && !c.staffPermissions?.length) throw new Error('Admins or assigned staff only'); };
const me = async (c: Ctx) => (await rows('player_profiles', where('user_email', '==', c.email), limit(1)))[0];
// Stable, collision-resistant numeric ID derived from Firebase UID. Multiple screens can
// initialise the same player concurrently, so the same account must always write one doc.
const stablePlayerId = (uid: string) => {
  let hash = 14695981039346656037n;
  for (let i = 0; i < uid.length; i++) {
    hash ^= BigInt(uid.charCodeAt(i));
    hash = (hash * 1099511628211n) & 0x1fffffffffffffn;
  }
  return Number(hash || 1n);
};
const singleton = (id: string, dflt: any = {}) => async () => [{ ...dflt, ...((await one('settings', id)) ?? {}) }];
const mapStoreItem = (item: any) => ({
  id: Number(item.id), productId: item.product_id ?? item.productId ?? null,
  productName: item.product_name ?? item.productName ?? 'Item',
  productImageUrl: item.product_image_url ?? item.productImageUrl ?? null,
  unitPrice: Number(item.unit_price ?? item.unitPrice ?? 0),
  quantity: Number(item.quantity ?? 0), lineTotal: Number(item.line_total ?? item.lineTotal ?? 0),
  variantId: item.variant_id ?? item.variantId ?? null, variantName: item.variant_name ?? item.variantName ?? null,
  variantOptions: item.variant_options ?? item.variantOptions ?? null,
});
const storeItemsForOrder = (items: any[], orderId: number) =>
  items.filter(item => String(item.order_id) === String(orderId))
    .sort((a,b) => Number(a.id) - Number(b.id)).map(mapStoreItem);

const updateMatchStatsInTransaction = async (tx: any, match: any, nextStatus: string, nextWinnerId: number | null) => {
  const playerIds = [...new Set([Number(match.player_a_id), Number(match.player_b_id)]
    .filter(id => Number.isFinite(id) && id > 0))];
  const refs = playerIds.map(id => doc(db, 'player_profiles', String(id)));
  const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
  const wasCompleted = match.status === 'completed';
  const willBeCompleted = nextStatus === 'completed';

  snapshots.forEach((snapshot, index) => {
    if (!snapshot.exists()) throw new Error('A player in this match no longer exists.');
    const playerId = playerIds[index];
    const data = snapshot.data();
    const matchDelta = Number(willBeCompleted) - Number(wasCompleted);
    const winDelta = (nextWinnerId === playerId ? 1 : 0) - (wasCompleted && match.winner_id === playerId ? 1 : 0);
    if (matchDelta !== 0 || winDelta !== 0) {
      tx.update(refs[index], {
        total_matches: Math.max(0, Number(data.total_matches || 0) + matchDelta),
        total_wins: Math.max(0, Number(data.total_wins || 0) + winDelta),
        points: Math.max(0, Number(data.points || 0) + winDelta * 10),
        updated_at: new Date().toISOString(),
      });
    }
  });
};

const monthDepositData = async (p: any, c: Ctx) => {
  adminOnly(c);
  const rawMonth = String(p.monthStart || new Date().toISOString()).slice(0, 7);
  const parts = rawMonth.split('-').map(Number);
  const year = parts[0], month = parts[1];
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Choose a valid report month.');
  }
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const [transactions, players] = await Promise.all([
    rows('wallet_transactions', where('type', '==', 'deposit'), limit(5000)),
    rows('player_profiles'),
  ]);
  const playerById = new Map(players.map(player => [String(player.id), player]));
  const grouped = new Map<string, any>();
  for (const tx of transactions) {
    if (tx.status !== 'approved') continue;
    const date = tx.created_at?.toDate ? tx.created_at.toDate() : new Date(tx.created_at);
    if (!Number.isFinite(date.getTime()) || date < start || date >= end) continue;
    const key = String(tx.player_id);
    const player = playerById.get(key);
    if (!player) continue;
    const row = grouped.get(key) || {
      player_id: player.id, username: player.username, user_email: player.user_email,
      deposit_count: 0, total_deposited: 0, total_manual_upi: 0, total_gateway: 0, last_deposit_at: null,
    };
    const amount = Number(tx.amount) || 0;
    row.deposit_count += 1;
    row.total_deposited += amount;
    if (tx.deposit_method === 'manual_upi') row.total_manual_upi += amount;
    else row.total_gateway += amount;
    const createdAt = date.toISOString();
    if (!row.last_deposit_at || createdAt > row.last_deposit_at) row.last_deposit_at = createdAt;
    grouped.set(key, row);
  }
  const rowsOut = [...grouped.values()].sort((a,b) => b.total_deposited - a.total_deposited || String(a.username).localeCompare(String(b.username)));
  return { rows: rowsOut, start, end };
};


const indiaCalendarDay = (offsetDays = 0) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (name: string) => parts.find(x => x.type === name)?.value || '';
  const year = Number(part('year')), month = Number(part('month')), day = Number(part('day'));
  const midnightMs = Date.UTC(year, month - 1, day) + offsetDays * 86400000;
  const date = new Date(midnightMs);
  return { key: date.toISOString().slice(0, 10), midnightMs };
};
const indiaDateKeyForValue = (value: any) => {
  if (!value) return '';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (name: string) => parts.find(x => x.type === name)?.value || '';
  return part('year') + '-' + part('month') + '-' + part('day');
};

const dailyQuestProgress = async (playerId: number) => {
  const today = indiaCalendarDay(0);
  const start = new Date(today.midnightMs - 330 * 60000);
  const end = new Date(start.getTime() + 86400000);
  const [quests, registrations, results, matches] = await Promise.all([
    rows('daily_quests', where('player_id', '==', playerId)),
    rows('registrations', where('player_id', '==', playerId)),
    rows('match_results', where('player_id', '==', playerId)),
    rows('matches', where('updated_at', '>=', start.toISOString()), where('updated_at', '<', end.toISOString())),
  ]);
  const quest = quests.find(q => String(q.quest_date || '').slice(0, 10) === today.key);
  const matchIds = new Set(matches.filter(m => indiaDateKeyForValue(m.updated_at) === today.key).map(m => String(m.id)));
  const resultsToday = results.filter(r => matchIds.has(String(r.match_id)));
  const joinCount = registrations.filter(r => indiaDateKeyForValue(r.registered_at) === today.key).length;
  const winCount = resultsToday.filter(r => Number(r.rank_position) <= 3).length;
  const killCount = resultsToday.reduce((sum, r) => sum + Math.max(0, Number(r.kills) || 0), 0);
  return {
    dayId: String(playerId) + '_' + today.midnightMs,
    questDate: today.key,
    checkedIn: quest?.checked_in === true,
    claimed: quest?.claimed === true,
    joinCount, winCount, killCount,
    eligible: quest?.checked_in === true && joinCount >= 5 && winCount >= 5 && killCount >= 15,
  };
};

const money2 = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100;

/**
 * Spark-compatible cancellation settlement.
 * Each player's wallet restoration, refund ledger row, registration status and notification
 * are committed in one Firestore transaction. Deterministic refund IDs make retries safe.
 * The overall tournament is processed per registration, so an interrupted admin session
 * can resume by saving the tournament as cancelled again.
 */
const cancelTournamentAndRefundSpark = async (tournamentId: number, c: Ctx) => {
  adminOnly(c);
  const legacyRef = doc(db, 'tournaments', String(tournamentId));
  const publicRef = doc(db, 'public_tournaments', String(tournamentId));
  let tournamentData: any = null;
  let hasLegacy = false;

  await runTransaction(db, async tx => {
    const [legacy, published] = await Promise.all([tx.get(legacyRef), tx.get(publicRef)]);
    if (!legacy.exists() && !published.exists()) throw new Error('Tournament not found.');
    hasLegacy = legacy.exists();
    tournamentData = (published.data() || legacy.data()) as any;
    const stamp = new Date().toISOString();
    if (legacy.exists()) {
      tx.set(legacyRef, {
        status: 'cancelled', cancellation_refund_status: 'processing', updated_at: stamp,
      }, { merge: true });
    }
    if (published.exists()) {
      tx.set(publicRef, {
        status: 'cancelled', cancellation_refund_status: 'processing', updated_at: stamp,
      }, { merge: true });
    } else {
      const source = (legacy.data() || {}) as any;
      const publicFields = [
        'id', 'game_id', 'mode_id', 'title', 'description', 'entry_fee', 'entry_coins',
        'prize_pool', 'max_participants', 'rules', 'banner_url', 'start_time', 'end_time',
        'is_featured', 'is_sunday_special', 'team_size_override', 'category', 'created_at',
        'arena_pass_eligible', 'arena_pass_early_access', 'registered_count',
      ];
      const safe = Object.fromEntries(publicFields
        .filter(key => source[key] !== undefined).map(key => [key, source[key]]));
      tx.set(publicRef, {
        ...safe, id: tournamentId, status: 'cancelled',
        cancellation_refund_status: 'processing', updated_at: stamp,
      });
    }
  });

  const registrationsSnap = await getDocs(query(
    collection(db, 'registrations'), where('tournament_id', '==', tournamentId),
  ));
  const [walletLedger, coinLedger] = await Promise.all([
    getDocs(query(collection(db, 'wallet_transactions'), where('tournament_id', '==', tournamentId))),
    getDocs(query(collection(db, 'coin_transactions'), where('tournament_id', '==', tournamentId))),
  ]);

  const usedWalletEntries = new Set<string>();
  const usedCoinEntries = new Set<string>();
  const expectedCoins = Math.max(0, Number(tournamentData?.entry_coins || 0));
  let refunded = 0;
  let skipped = 0;
  const failures: Array<{ registrationId: string; reason: string }> = [];

  for (const row of registrationsSnap.docs) {
    const registration = row.data() as any;
    const playerId = Number(registration.player_id);
    const cashAmount = money2(registration.amount_paid);

    if (!Number.isSafeInteger(playerId) || playerId <= 0) {
      failures.push({ registrationId: row.id, reason: 'Invalid player reference.' });
      continue;
    }
    if (registration.refund_status === 'refunded') {
      skipped++;
      continue;
    }
    if (cashAmount <= 0 && expectedCoins <= 0) {
      skipped++;
      continue;
    }

    const walletCandidates = walletLedger.docs.filter(s => {
      const d = s.data() as any;
      return d.type === 'entry_fee' && Number(d.player_id) === playerId && !usedWalletEntries.has(s.id);
    });
    let walletEntry: any = null;
    if (cashAmount > 0) {
      const exact = walletCandidates.filter(s => String((s.data() as any).registration_id || '') === row.id);
      if (exact.length === 1) walletEntry = exact[0];
      else if (exact.length > 1) {
        failures.push({ registrationId: row.id, reason: 'Multiple original wallet entries match this registration.' });
        continue;
      } else {
        const matches = walletCandidates.filter(s =>
          Math.abs(money2((s.data() as any).amount) - cashAmount) <= 0.01);
        if (matches.length === 1) walletEntry = matches[0];
        else {
          failures.push({
            registrationId: row.id,
            reason: matches.length > 1
              ? 'Original wallet entry is ambiguous; admin review is required.'
              : 'Original wallet entry is missing; admin review is required.',
          });
          continue;
        }
      }
    }

    const coinCandidates = coinLedger.docs.filter(s => {
      const d = s.data() as any;
      return d.type === 'entry_spend' && Number(d.player_id) === playerId
        && Number(d.amount) < 0 && !usedCoinEntries.has(s.id);
    });
    let coinEntry: any = null;
    if (expectedCoins > 0) {
      const exact = coinCandidates.filter(s => String((s.data() as any).registration_id || '') === row.id);
      if (exact.length === 1) coinEntry = exact[0];
      else if (exact.length > 1) {
        failures.push({ registrationId: row.id, reason: 'Multiple original coin entries match this registration.' });
        continue;
      } else {
        const matches = coinCandidates.filter(s =>
          Math.abs(Math.abs(Number((s.data() as any).amount)) - expectedCoins) <= 0.001);
        if (matches.length === 1) coinEntry = matches[0];
        else {
          failures.push({
            registrationId: row.id,
            reason: matches.length > 1
              ? 'Original coin entry is ambiguous; admin review is required.'
              : 'Original coin entry is missing; admin review is required.',
          });
          continue;
        }
      }
    }

    const refundId = 'cancel_refund_' + tournamentId + '_' + row.id;
    const coinRefundId = 'cancel_coin_refund_' + tournamentId + '_' + row.id;
    const walletDocRef = doc(db, 'wallets', String(playerId));
    const refundRef = doc(db, 'wallet_transactions', refundId);
    const coinRefundRef = doc(db, 'coin_transactions', coinRefundId);
    const registrationRef = row.ref;

    try {
      const didRefund = await runTransaction(db, async tx => {
        const reads = [
          tx.get(publicRef), tx.get(registrationRef), tx.get(walletDocRef),
          tx.get(refundRef), tx.get(coinRefundRef),
        ];
        if (walletEntry) reads.push(tx.get(walletEntry.ref));
        if (coinEntry) reads.push(tx.get(coinEntry.ref));
        const snapshots = await Promise.all(reads);
        const tournamentSnap = snapshots[0];
        const registrationSnap = snapshots[1];
        const walletSnap = snapshots[2];
        const refundSnap = snapshots[3];
        const coinRefundSnap = snapshots[4];
        const entrySnap = walletEntry ? snapshots[5] : null;
        const coinEntrySnap = coinEntry ? snapshots[walletEntry ? 6 : 5] : null;

        if (!tournamentSnap.exists() || tournamentSnap.data()?.status !== 'cancelled') {
          throw new Error('Tournament cancellation has not been confirmed.');
        }
        if (!registrationSnap.exists()) return false;
        const currentReg = registrationSnap.data() as any;
        if (currentReg.refund_status === 'refunded') return false;
        if (refundSnap.exists() || coinRefundSnap.exists()) {
          throw new Error('A refund record already exists without a completed registration marker. Admin review is required.');
        }

        const stamp = new Date().toISOString();
        let coinsRefunded = 0;
        if (cashAmount > 0) {
          if (!entrySnap?.exists()) throw new Error('Original wallet entry is missing.');
          const entry = entrySnap.data() as any;
          const split = entry.split;
          const splitDeposit = Number(split?.deposit), splitBonus = Number(split?.bonus), splitWinnings = Number(split?.winnings);
          if (![splitDeposit, splitBonus, splitWinnings].every(Number.isFinite)
            || [splitDeposit, splitBonus, splitWinnings].some(v => v < 0)
            || Math.abs(money2(splitDeposit + splitBonus + splitWinnings) - cashAmount) > 0.01
            || Math.abs(money2(entry.amount) - cashAmount) > 0.01) {
            throw new Error('Original wallet split does not match the amount paid; admin review is required.');
          }
          const current = walletSnap.exists() ? walletSnap.data() as any : {};
          const restored = {
            deposit: money2(Number(current.deposit || 0) + splitDeposit),
            bonus: money2(Number(current.bonus || 0) + splitBonus),
            winnings: money2(Number(current.winnings || 0) + splitWinnings),
            updated_at: stamp,
          };
          tx.set(walletDocRef, restored, { merge: true });
          tx.set(refundRef, {
            id: refundId, player_id: playerId, type: 'entry_fee_refund', amount: cashAmount,
            status: 'approved', bucket: null,
            split: { deposit: splitDeposit, bonus: splitBonus, winnings: splitWinnings },
            tournament_id: tournamentId, registration_id: row.id,
            reference_note: 'Automatic wallet refund: admin cancelled tournament',
            original_entry_transaction_id: entry.id, created_at: stamp, updated_at: stamp,
          });
        }

        if (expectedCoins > 0) {
          if (!coinEntrySnap?.exists()) throw new Error('Original coin entry is missing.');
          const originalCoin = coinEntrySnap.data() as any;
          coinsRefunded = Math.abs(Number(originalCoin.amount));
          if (!Number.isFinite(coinsRefunded) || coinsRefunded <= 0
            || Math.abs(coinsRefunded - expectedCoins) > 0.001) {
            throw new Error('Original coin amount does not match the tournament entry fee.');
          }
          tx.set(coinRefundRef, {
            id: coinRefundId, player_id: playerId, type: 'entry_spend_refund',
            amount: coinsRefunded, tournament_id: tournamentId, registration_id: row.id,
            reference_note: 'Automatic coin refund: admin cancelled tournament',
            original_entry_transaction_id: originalCoin.id,
            expires_at: originalCoin.expires_at || null, created_at: stamp, updated_at: stamp,
          });
        }

        tx.update(registrationRef, {
          refund_status: 'refunded',
          refund_transaction_id: cashAmount > 0 ? refundId : null,
          coin_refund_transaction_id: coinsRefunded > 0 ? coinRefundId : null,
          refunded_at: stamp, updated_at: stamp,
        });
        const notificationId = String(newId());
        const refundText = [
          cashAmount > 0 ? '₹' + cashAmount : '',
          coinsRefunded > 0 ? coinsRefunded + ' coins' : '',
        ].filter(Boolean).join(' and ');
        tx.set(doc(db, 'notifications', notificationId), {
          id: notificationId, player_id: playerId, title: 'Tournament cancelled — entry refunded',
          message: refundText + ' has been returned to your Arena League account.',
          type: 'success', is_read: false, created_at: stamp,
        });
        return true;
      });
      if (didRefund) {
        refunded++;
        if (walletEntry) usedWalletEntries.add(walletEntry.id);
        if (coinEntry) usedCoinEntries.add(coinEntry.id);
      } else {
        skipped++;
      }
    } catch (error: any) {
      failures.push({
        registrationId: row.id,
        reason: String(error?.message || 'Refund failed; retry from the admin tournament screen.').slice(0, 240),
      });
    }
  }

  const totalRefundable = registrationsSnap.docs.filter(s => {
    const r = s.data() as any;
    return money2(r.amount_paid) > 0 || expectedCoins > 0;
  }).length;
  const completed = failures.length === 0;
  const finalStatus = completed ? 'completed' : 'needs_review';
  const finalStamp = new Date().toISOString();
  await Promise.all([
    setDoc(publicRef, {
      cancellation_refund_status: finalStatus, cancellation_refunds_total: totalRefundable,
      cancellation_refunds_completed: refunded + skipped, cancellation_refunds_failed: failures.length,
      cancellation_refund_updated_at: finalStamp, updated_at: finalStamp,
    }, { merge: true }),
    ...(hasLegacy ? [setDoc(legacyRef, {
      cancellation_refund_status: finalStatus, cancellation_refunds_total: totalRefundable,
      cancellation_refunds_completed: refunded + skipped, cancellation_refunds_failed: failures.length,
      cancellation_refund_updated_at: finalStamp, updated_at: finalStamp,
    }, { merge: true })] : []),
  ]);

  return {
    success: completed, tournament_id: tournamentId, refunded, skipped,
    failed: failures.length, failures: failures.slice(0, 20), refund_status: finalStatus,
  };
};

export const core: Record<string, Handler> = {
  // ---------------- profile ----------------
  loadMyProfile: async (p, c) => {
    const pr = await me(c); if (!pr) return [];
    const g = pr.favorite_game_id ? await one('games', pr.favorite_game_id) : null;
    return [{ ...pr, favorite_game_name: g?.name ?? null }];
  },
  createMyProfile: async (p, c) => {
    if (!c.email) throw new Error('A signed-in email account is required to create a player profile');
    const existing = await me(c);
    if (existing) {
      if (existing.uid === c.uid) return { id: existing.id };
      if (!existing.uid && c.emailVerified) {
        await patch('player_profiles', existing.id, { uid: c.uid });
        return { id: existing.id };
      }
      throw new Error('A profile already exists for this email. Verify the email address and sign in again.');
    }

    const requestedName = String(p.username || c.email.split('@')[0]).trim().slice(0, 24);
    const username = requestedName.length >= 3 ? requestedName : `Player${c.uid.slice(0, 4)}`;

    let referredByPlayerId: number | null = null;
    const referralCode = String(p.referredByCode || '').trim().toUpperCase();
    if (referralCode) {
      const referrers = await rows('player_profiles', where('referral_code', '==', referralCode), limit(1));
      if (referrers[0] && referrers[0].uid !== c.uid) referredByPlayerId = referrers[0].id;
    }

    const id = stablePlayerId(c.uid);
    const profileRef = doc(db, 'player_profiles', String(id));
    const existingAtStableId = await one('player_profiles', id);
    if (existingAtStableId) {
      if (existingAtStableId.uid === c.uid) return { id };
      throw new Error('Could not safely create your player profile. Please contact Arena League support.');
    }

    // Stable UID-derived code and Auth creation timestamp make concurrent first-login
    // writes identical. This prevents duplicate hooks from tripping profile update rules.
    const code = `AP-${id.toString(36).toUpperCase()}`;
    const createdAt = c.createdAt || new Date().toISOString();
    await setDoc(profileRef, {
      id,
      uid: c.uid,
      user_email: c.email,
      username,
      avatar_url: p.avatarUrl ?? null,
      favorite_game_id: null,
      bio: null,
      status: 'active',
      total_wins: 0,
      total_matches: 0,
      points: 0,
      referral_code: code,
      referred_by_player_id: referredByPlayerId,
      created_at: createdAt,
      updated_at: createdAt,
    }, { merge: true });
    return { id };
  },
  updateMyProfile: async (p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Player profile not found');
    const username = String(p.username ?? profile.username).trim().slice(0, 24);
    if (username.length < 3) throw new Error('Username must contain at least 3 characters');
    const birthday = p.birthday == null || p.birthday === '' ? null : String(p.birthday);
    if (birthday && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) throw new Error('Birthday must be a valid date');
    const favoriteGameId = p.favoriteGameId == null || p.favoriteGameId === '' ? null : Number(p.favoriteGameId);
    if (favoriteGameId !== null && !Number.isFinite(favoriteGameId)) throw new Error('Invalid favorite game');
    await patch('player_profiles', profile.id, {
      username,
      avatar_url: p.avatarUrl ?? profile.avatar_url ?? null,
      favorite_game_id: favoriteGameId,
      bio: p.bio == null ? null : String(p.bio).slice(0, 280),
      birthday,
    });
    return { ok: true };
  },
  loadGames: async () => (await rows('games')).filter(g => g.is_active === true)
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || String(a.name).localeCompare(String(b.name))),
  loadGameModes: async p => {
    if (!p.gameId) return [];
    return (await rows('game_modes', where('game_id', '==', Number(p.gameId))))
      .filter(m => m.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || String(a.name).localeCompare(String(b.name)))
      .map(m => ({ ...m, game_name: null }));
  },
  loadTournaments: async (p,c) => {
    // Keep legacy records available to the admin while publishing only safe fields.
    let registrations: any[] = [];
    if(c.isAdmin){
      const [legacy,adminRegistrations,profiles]=await Promise.all([
        rows('tournaments'),rows('registrations'),rows('player_profiles'),
      ]);
      registrations = adminRegistrations;
      const profileById=new Map(profiles.map(player=>[String(player.id),player]));
      const fields=['id','game_id','mode_id','title','description','status','entry_fee','entry_coins',
        'prize_pool','max_participants','rules','banner_url','start_time','end_time','is_featured',
        'is_sunday_special','team_size_override','category','created_at','updated_at',
        'arena_pass_eligible','arena_pass_early_access'];
      for(const tournament of legacy){
        // Resume an interrupted or previously flagged refund run when an admin opens tournaments.
        if(tournament.status==='cancelled'
          && (Number(tournament.entry_fee||0)>0 || Number(tournament.entry_coins||0)>0)
          && tournament.cancellation_refund_status!=='completed'){
          try {
            await cancelTournamentAndRefundSpark(Number(tournament.id),c);
          } catch(error) {
            console.error('Could not resume tournament cancellation refunds:',error);
          }
        }
        const safe=Object.fromEntries(fields.filter(field=>tournament[field]!==undefined)
          .map(field=>[field,tournament[field]]));
        safe.registered_count=registrations.filter(r=>String(r.tournament_id)===String(tournament.id)).length;
        await put('public_tournaments',{...safe,id:tournament.id});
        const privateFields=['room_id','room_password','room_code','room_link','room_url','match_password'];
        const room=Object.fromEntries(privateFields.filter(field=>tournament[field]!=null)
          .map(field=>[field,tournament[field]]));
        if(Object.keys(room).length)await put('tournament_private_rooms',{
          id:tournament.id,tournament_id:tournament.id,...room,updated_at:new Date().toISOString(),
        });
        for(const registration of registrations.filter(r=>String(r.tournament_id)===String(tournament.id))){
          const player=profileById.get(String(registration.player_id));
          if(!player?.uid)continue;
          const accessId=`${tournament.id}_${player.uid}`;
          await put('tournament_room_access',{
            id:accessId,tournament_id:tournament.id,player_id:player.id,player_uid:player.uid,
            registration_id:String(registration.id),
          });
        }
      }
    }
    const [tournaments,profile,games,modes,privateRooms]=await Promise.all([
      rows('public_tournaments'),me(c),rows('games'),rows('game_modes'),
      c.isAdmin?rows('tournament_private_rooms'):Promise.resolve([]),
    ]);
    // Firestore rules cannot safely filter an unrestricted registrations collection for players.
    const mine=c.isAdmin?await rows('registrations')
      :profile?await rows('registrations',where('player_id','==',Number(profile.id))):[];
    const gameById=new Map(games.map(g=>[String(g.id),g]));
    const modeById=new Map(modes.map(m=>[String(m.id),m]));
    const roomById=new Map(privateRooms.map(room=>[String(room.tournament_id??room.id),room]));
    return tournaments
      .filter(t=>!p.gameId||String(t.game_id)===String(p.gameId))
      .filter(t=>!p.status||String(t.status)===String(p.status))
      .filter(t=>!p.modeId||String(t.mode_id)===String(p.modeId))
      .sort((a,b)=>String(a.start_time||'').localeCompare(String(b.start_time||'')))
      .map(t=>{
        const registration=mine.find(r=>String(r.tournament_id)===String(t.id));
        const game=gameById.get(String(t.game_id));
        const mode=modeById.get(String(t.mode_id));
        const room=roomById.get(String(t.id));
        const registeredCount=c.isAdmin?registrations.filter(r=>String(r.tournament_id)===String(t.id)).length:Number(t.registered_count||0);
        return {...t,game_name:game?.name??null,game_slug:game?.slug??null,
          game_icon_url:game?.icon_url??null,mode_name:mode?.name??null,
          mode_type:mode?.mode_type??null,team_size:mode?.team_size??null,
          registered_count:registeredCount,room_id:c.isAdmin?(room?.room_id??null):null,
          room_password:c.isAdmin?(room?.room_password??null):null,
          is_registered:!!registration,my_slot_number:registration?.slot_number??null};
      });
  },
  loadAnalyticsOverview: async (_p,c) => {
    adminOnly(c);
    const [legacyTournaments,publicTournaments,players,wallet,registrations,posts,polls,giveaways]=await Promise.all([
      rows('tournaments'),rows('public_tournaments'),rows('player_profiles'),rows('wallet_transactions'),
      rows('registrations'),rows('community_posts'),rows('polls'),rows('giveaways'),
    ]);
    const tournamentRows=legacyTournaments.length?legacyTournaments:publicTournaments;
    return [{
      active_tournaments:tournamentRows.filter(t=>['live','upcoming'].includes(String(t.status))).length,
      total_players:players.length,
      pending_wallet_requests:wallet.filter(w=>w.status==='pending').length,
      total_deposits:wallet.filter(w=>w.status==='approved'&&w.type==='deposit')
        .reduce((sum,w)=>sum+Number(w.amount||0),0),
      total_registrations:registrations.length,
      total_community_posts:posts.length,
      active_polls:polls.filter(p=>p.status==='active').length,
      active_giveaways:giveaways.filter(g=>g.status==='active').length,
    }];
  },
  createTournament: async (p,c) => {
    adminOnly(c);
    const gameId=Number(p.gameId), modeId=p.modeId==null||p.modeId===''?null:Number(p.modeId);
    const title=String(p.title||'').trim().slice(0,120);
    const status=String(p.status||'upcoming');
    const entryFee=Number(p.entryFee||0), prizePool=Number(p.prizePool||0);
    const maxParticipants=Number(p.maxParticipants||0), entryCoins=Number(p.entryCoins||0);
    if(!Number.isInteger(gameId)||gameId<=0||title.length<2)throw new Error('Choose a game and enter a valid tournament title');
    if(modeId!==null&&(!Number.isInteger(modeId)||modeId<=0))throw new Error('Select a valid game mode');
    if(!['upcoming','live','completed','cancelled'].includes(status))throw new Error('Invalid tournament status');
    if(!Number.isFinite(entryFee)||entryFee<0||!Number.isFinite(prizePool)||prizePool<0
      ||!Number.isInteger(maxParticipants)||maxParticipants<1||!Number.isInteger(entryCoins)||entryCoins<0)
      throw new Error('Enter valid fee, prize, capacity and coin values');
    if(entryFee>0||entryCoins>0||p.isSundaySpecial===true)
      throw new Error('The Firebase Spark edition can publish free standard tournaments only. Paid and coin-entry tournaments are paused to protect player funds.');
    const id=newId(), now=new Date().toISOString();
    const data={id,game_id:gameId,title,mode_id:modeId,status,entry_fee:entryFee,prize_pool:prizePool,
      max_participants:maxParticipants,rules:p.rules??null,banner_url:p.bannerUrl??null,
      start_time:p.startTime??null,end_time:p.endTime??null,is_featured:!!p.isFeatured,
      is_sunday_special:!!p.isSundaySpecial,entry_coins:entryCoins,
      arena_pass_eligible:!!p.arenaPassEligible,arena_pass_early_access:!!p.arenaPassEarlyAccess,
      created_at:now,updated_at:now,registered_count:0};
    await put('tournaments',{...data,room_id:p.roomId||null,room_password:p.roomPassword||null});
    await put('public_tournaments',data);
    if(p.roomId||p.roomPassword)await put('tournament_private_rooms',{
      id,tournament_id:id,room_id:p.roomId||null,room_password:p.roomPassword||null,
    });
    return {id};
  },
  updateTournament: async (p,c) => {
    adminOnly(c);
    const id=Number(p.id);
    if(!Number.isInteger(id)||id<=0)throw new Error('Invalid tournament');
    const previous=await one('tournaments',id)??await one('public_tournaments',id);
    if(!previous)throw new Error('Tournament not found');
    const gameId=Number(p.gameId), modeId=p.modeId==null||p.modeId===''?null:Number(p.modeId);
    const title=String(p.title||'').trim().slice(0,120),status=String(p.status||'upcoming');
    const entryFee=Number(p.entryFee ?? previous.entry_fee ?? 0),prizePool=Number(p.prizePool||0);
    const maxParticipants=Number(p.maxParticipants||previous.max_participants||0);
    const entryCoins=Number(p.entryCoins ?? previous.entry_coins ?? 0);
    const requestedSundaySpecial=p.isSundaySpecial==null
      ? previous.is_sunday_special===true : p.isSundaySpecial===true;
    if(!Number.isInteger(gameId)||gameId<=0||title.length<2)throw new Error('Choose a game and enter a valid tournament title');
    if(modeId!==null&&(!Number.isInteger(modeId)||modeId<=0))throw new Error('Select a valid game mode');
    if(!['upcoming','live','completed','cancelled'].includes(status))throw new Error('Invalid tournament status');
    if(!Number.isFinite(entryFee)||entryFee<0||!Number.isFinite(prizePool)||prizePool<0
      ||!Number.isInteger(maxParticipants)||maxParticipants<1||!Number.isInteger(entryCoins)||entryCoins<0)
      throw new Error('Enter valid fee, prize, capacity and coin values');
    // On Spark, an admin starts (or resumes) deterministic per-player refunds when cancelling.
    // Entry terms are never changed as part of the cancellation operation.
    if(status==='cancelled'){
      if(entryFee!==Number(previous.entry_fee||0) || entryCoins!==Number(previous.entry_coins||0)
        || requestedSundaySpecial!==(previous.is_sunday_special===true))
        throw new Error('Keep the original entry fee and entry type unchanged when cancelling this tournament.');
      const settlement = await cancelTournamentAndRefundSpark(id,c);
      return {ok:settlement.success, refund_status:settlement.refund_status,
        refunded:settlement.refunded, skipped:settlement.skipped, failed:settlement.failed};
    }
    if(entryFee>0||entryCoins>0||p.isSundaySpecial===true)
      throw new Error('The Firebase Spark edition can publish free standard tournaments only. Paid and coin-entry tournaments are paused.');
    const registeredPlayers = await rows('registrations', where('tournament_id', '==', id));
    if(registeredPlayers.length && (Number(previous.entry_fee||0)>0 || Number(previous.entry_coins||0)>0 || previous.is_sunday_special===true)
      && (entryFee!==Number(previous.entry_fee||0) || entryCoins!==Number(previous.entry_coins||0)))
      throw new Error('This tournament already has registered players with an entry cost. Its entry terms cannot be changed on Firebase Spark.');
    const data={id,game_id:gameId,title,mode_id:modeId,status,entry_fee:entryFee,prize_pool:prizePool,
      max_participants:maxParticipants,rules:p.rules??null,banner_url:p.bannerUrl??null,
      start_time:p.startTime??null,end_time:p.endTime??null,is_featured:!!p.isFeatured,
      is_sunday_special:!!p.isSundaySpecial,entry_coins:entryCoins,
      arena_pass_eligible:!!p.arenaPassEligible,arena_pass_early_access:!!p.arenaPassEarlyAccess,
      created_at:previous.created_at??new Date().toISOString(),updated_at:new Date().toISOString(),
      registered_count:previous.registered_count??0};
    await put('tournaments',{...previous,...data,room_id:p.roomId||null,room_password:p.roomPassword||null});
    await put('public_tournaments',data);
    await put('tournament_private_rooms',{id,tournament_id:id,room_id:p.roomId||null,room_password:p.roomPassword||null});
    return {ok:true};
  },
  deleteTournament: async (p,c) => {
    adminOnly(c);
    const id=Number(p.id);
    if(!Number.isInteger(id)||id<=0)throw new Error('Invalid tournament');
    const tournament=await one('tournaments',id)??await one('public_tournaments',id);
    if(!tournament)throw new Error('Tournament not found');
    const registrations=await rows('registrations',where('tournament_id','==',id));
    if(registrations.length)throw new Error('This tournament has registered players. It cannot be deleted on Firebase Spark; keep the records for player protection.');
    await Promise.all([
      remove('tournaments',id),remove('public_tournaments',id),remove('tournament_private_rooms',id),
    ]);
    return {ok:true};
  },
  loadTournamentById: async (p,c) => {
    const id=Number(p.id??p.tournamentId);
    if(!Number.isFinite(id)||id<=0)return [];
    let tournament=await one('public_tournaments',id);
    if(!tournament&&c.isAdmin){
      const legacy=await one('tournaments',id);
      if(legacy){
        const fields=['id','game_id','mode_id','title','description','status','entry_fee','entry_coins',
          'prize_pool','max_participants','rules','banner_url','start_time','end_time','is_featured',
          'is_sunday_special','team_size_override','category','created_at','updated_at'];
        const safe=Object.fromEntries(fields.filter(field=>legacy[field]!==undefined)
          .map(field=>[field,legacy[field]]));
        tournament={...safe,id:legacy.id};
        await put('public_tournaments',tournament);
        const roomFields=['room_id','room_password','room_code','room_link','room_url','match_password'];
        const room=Object.fromEntries(roomFields.filter(field=>legacy[field]!=null)
          .map(field=>[field,legacy[field]]));
        if(Object.keys(room).length)await put('tournament_private_rooms',{
          id,tournament_id:id,...room,updated_at:new Date().toISOString(),
        });
      }
    }
    if(!tournament)return [];
    const [game, mode] = await Promise.all([
      tournament.game_id ? one('games', tournament.game_id) : null,
      tournament.mode_id ? one('game_modes', tournament.mode_id) : null,
    ]);
    const resolvedTeamSize = Number(tournament.team_size_override || mode?.team_size || 1);
    const profile=await me(c);
    const registrations=c.isAdmin
      ?await rows('registrations',where('tournament_id','==',id))
      :profile?await rows('registrations',where('tournament_id','==',id),where('player_id','==',Number(profile.id))):[];
    const registration=profile?registrations.find(r=>String(r.player_id)===String(profile.id)):null;
    let room=null;
    if(c.isAdmin)room=await one('tournament_private_rooms',id);
    else if(profile&&registration){
      const accessId=`${id}_${c.uid}`;
      let access=await one('tournament_room_access',accessId);
      if(!access){
        access={id:accessId,tournament_id:id,player_id:profile.id,player_uid:c.uid,
          registration_id:String(registration.id)};
        await put('tournament_room_access',access);
      }
      room=await one('tournament_private_rooms',id);
    }
    return [{
      ...tournament,
      game_name: game?.name ?? null,
      game_slug: game?.slug ?? null,
      game_icon_url: game?.icon_url ?? null,
      mode_name: mode?.name ?? null,
      mode_type: mode?.mode_type ?? null,
      team_size: Number.isFinite(resolvedTeamSize) && resolvedTeamSize > 0 ? resolvedTeamSize : 1,
      room_id: room?.room_id ?? null,
      room_password: room?.room_password ?? null,
      room_code: room?.room_code ?? null,
      room_link: room?.room_link ?? null,
    }];
  },

  loadRegistrationsByTournament: async (p,c) => {
    const [registrations, players, subscriptions] = await Promise.all([
      rows('registrations', where('tournament_id', '==', Number(p.tournamentId))),
      rows('player_profiles'),
      c.isAdmin ? rows('arena_pass_subscriptions', where('status', '==', 'active')) : Promise.resolve([]),
    ]);
    const playersById = new Map(players.map(x => [String(x.id), x]));
    const activePass = new Set(subscriptions.filter(s => !s.current_period_end || new Date(s.current_period_end).getTime() > Date.now()).map(s => String(s.player_id)));
    return registrations
      .sort((a, b) => (a.slot_number ?? Infinity) - (b.slot_number ?? Infinity)
        || String(a.registered_at || '').localeCompare(String(b.registered_at || '')))
      .map(r => ({
        ...r,
        username: playersById.get(String(r.player_id))?.username ?? null,
        avatar_url: playersById.get(String(r.player_id))?.avatar_url ?? null,
        booked_by_username: playersById.get(String(r.booked_by_player_id))?.username ?? null,
        is_arena_pass_member: activePass.has(String(r.player_id)),
      }));
  },
  loadMyRegistration: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    return rows('registrations', where('tournament_id', '==', Number(p.tournamentId)), where('player_id', '==', profile.id));
  },
  loadTournamentSlots: async (p, c) => {
    const tournamentId = Number(p.tournamentId);
    const [registrations, locks, players] = await Promise.all([
      rows('registrations', where('tournament_id', '==', tournamentId)),
      rows('slot_locks', where('tournament_id', '==', tournamentId)),
      rows('player_profiles'),
    ]);
    const playersById = new Map(players.map(x => [String(x.id), x]));
    const occupied = registrations.filter(r => r.slot_number != null).map(r => ({
      slot_number: r.slot_number,
      team_index: r.team_index ?? null,
      team_slot: r.team_slot ?? null,
      in_game_name: r.in_game_name ?? null,
      player_id: r.player_id ?? null,
      booked_by_player_id: r.booked_by_player_id ?? null,
      amount_paid: Number(r.amount_paid || 0),
      username: playersById.get(String(r.player_id))?.username ?? null,
      booked_by_username: playersById.get(String(r.booked_by_player_id))?.username ?? null,
    }));
    const activeLocks = locks.filter(l => (l.expires_at?.toDate ? l.expires_at.toDate().getTime() : new Date(l.expires_at).getTime()) > Date.now()).map(l => ({
      slot_number: l.slot_number,
      team_index: null,
      team_slot: null,
      in_game_name: null,
      player_id: null,
      booked_by_player_id: l.locked_by_player_id ?? null,
      amount_paid: 0,
      username: null,
      booked_by_username: 'locked',
    }));
    return [...occupied, ...activeLocks];
  },
  loadMatchesByTournament: async p => {
    const [matches, players] = await Promise.all([
      rows('matches', where('tournament_id', '==', Number(p.tournamentId))),
      rows('player_profiles'),
    ]);
    const names = new Map(players.map(x => [String(x.id), x.username]));
    return matches.sort((a, b) => Number(a.round_number || 0) - Number(b.round_number || 0)
      || Number(a.match_number || 0) - Number(b.match_number || 0)).map(m => ({
        ...m,
        player_a_name: names.get(String(m.player_a_id)) ?? null,
        player_b_name: names.get(String(m.player_b_id)) ?? null,
        winner_name: names.get(String(m.winner_id)) ?? null,
      }));
  },
  // Spark Firestore implementation of admin-uploaded match ranks and kills.
  // Result rows are the trusted source used by the daily quest progress checker.
  uploadMatchResults: async (p, c) => {
    adminOnly(c);
    const matchId = Number(p.matchId), tournamentId = Number(p.tournamentId);
    const playerIds = Array.isArray(p.playerIds) ? p.playerIds.map(Number) : [];
    const ranks = Array.isArray(p.rankPositions) ? p.rankPositions.map(Number) : [];
    const kills = Array.isArray(p.kills) ? p.kills.map(Number) : [];
    const killAmounts = Array.isArray(p.killAmounts) ? p.killAmounts.map(Number) : [];
    const rankPrizes = Array.isArray(p.rankPrizeAmounts) ? p.rankPrizeAmounts.map(Number) : [];
    const count = playerIds.length;
    if (!Number.isSafeInteger(matchId) || matchId <= 0 || !Number.isSafeInteger(tournamentId) || tournamentId <= 0
      || count < 1 || count > 80 || [ranks, kills, killAmounts, rankPrizes].some(a => a.length !== count)) {
      throw new Error('Match results are incomplete or invalid.');
    }
    if (new Set(playerIds).size !== count || playerIds.some(id => !Number.isSafeInteger(id) || id <= 0)
      || ranks.some(n => !Number.isInteger(n) || n <= 0)
            || kills.some(n => !Number.isInteger(n) || n < 0)
      || killAmounts.some(n => !Number.isFinite(n) || n < 0)
      || rankPrizes.some(n => !Number.isFinite(n) || n < 0)) {
      throw new Error('Enter a unique rank and valid non-negative kills and prize amounts for each player.');
    }
    const [match, registrations, oldResults, oldPrizes] = await Promise.all([
      one('matches', matchId),
      rows('registrations', where('tournament_id', '==', tournamentId)),
      rows('match_results', where('match_id', '==', matchId)),
      rows('wallet_transactions', where('match_id', '==', matchId)),
    ]);
    if (!match || Number(match.tournament_id) !== tournamentId) throw new Error('Match or tournament not found.');
    const registrationByPlayer = new Map(registrations.map(r => [String(r.player_id), r]));
    if (playerIds.some(id => !registrationByPlayer.has(String(id)))) {
      throw new Error('Every player in the uploaded results must be registered for this tournament.');
    }
    const entries = playerIds.map((playerId, index) => {
      const registration = registrationByPlayer.get(String(playerId));
      const payoutPlayerId = Number(registration?.booked_by_player_id || playerId);
      const totalPayout = money2(kills[index] * killAmounts[index] + rankPrizes[index]);
      return {
        id: newId(), match_id: matchId, player_id: playerId, rank_position: ranks[index],
        kills: kills[index], kill_amount: money2(killAmounts[index]),
        rank_prize_amount: money2(rankPrizes[index]), total_payout: totalPayout,
        payout_player_id: payoutPlayerId,
      };
    });
    const winner = entries.find(entry => entry.rank_position === 1);
    if (!winner) throw new Error('Assign rank 1 to the match winner.');
    const payouts = new Map<number, number>();
    for (const entry of entries) if (entry.total_payout > 0) {
      payouts.set(entry.payout_player_id, money2((payouts.get(entry.payout_player_id) || 0) + entry.total_payout));
    }
    const newPrizeRows = [...payouts.entries()].map(([playerId, amount]) => ({
      id: newId(), player_id: playerId, type: 'prize', amount, status: 'approved',
      reference_note: 'Match winnings', tournament_id: tournamentId, match_id: matchId,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }));
    const matchRef = doc(db, 'matches', String(matchId));
    const oldResultRefs = oldResults.map(result => doc(db, 'match_results', String(result.id)));
    const oldPrizeRefs = oldPrizes.filter(prize => prize.type === 'prize').map(prize => doc(db, 'wallet_transactions', String(prize.id)));
    const newWinnerId = winner.player_id;
    await runTransaction(db, async tx => {
      const matchSnap = await tx.get(matchRef);
      const oldResultSnaps = await Promise.all(oldResultRefs.map(ref => tx.get(ref)));
      const oldPrizeSnaps = await Promise.all(oldPrizeRefs.map(ref => tx.get(ref)));
      if (!matchSnap.exists() || Number(matchSnap.data()?.tournament_id) !== tournamentId
        || String(matchSnap.data()?.updated_at || '') !== String(match.updated_at || '')) {
        throw new Error('The match changed while results were being saved. Refresh and try again.');
      }
      await updateMatchStatsInTransaction(tx, matchSnap.data(), 'completed', newWinnerId);
      oldResultSnaps.forEach((snap, index) => { if (snap.exists()) tx.delete(oldResultRefs[index]); });
      oldPrizeSnaps.forEach((snap, index) => { if (snap.exists()) tx.delete(oldPrizeRefs[index]); });
      const now = new Date().toISOString();
      entries.forEach(entry => tx.set(doc(db, 'match_results', String(entry.id)), {
        ...entry, created_at: now, updated_at: now,
      }));
      newPrizeRows.forEach(prize => tx.set(doc(db, 'wallet_transactions', String(prize.id)), prize));
      tx.update(matchRef, { winner_id: newWinnerId, status: 'completed', updated_at: now });
    });
    return entries.map(entry => ({ ...entry, payout_player_id: entry.payout_player_id }));
  },
  // ---------------- match results, app version and public information ----------------
  loadMatchResults: async p => {
    const matchId=Number(p.matchId);
    if(!Number.isFinite(matchId)||matchId<=0)return [];
    const [results,players]=await Promise.all([
      rows('match_results',where('match_id','==',matchId)),rows('player_profiles'),
    ]);
    const byId=new Map(players.map(player=>[String(player.id),player]));
    return results.sort((a,b)=>Number(a.rank_position||999)-Number(b.rank_position||999))
      .map(result=>({...result,username:byId.get(String(result.player_id))?.username??null,
        avatar_url:byId.get(String(result.player_id))?.avatar_url??null}));
  },
  loadMyAppVersionConfirmation: async (p,c) => {
    const profile=await me(c),versionId=Number(p.versionId);
    if(!profile||!Number.isFinite(versionId)||versionId<=0)return [];
    const row=await one('app_version_confirmations',`${versionId}_${profile.id}`);
    return row?[{id:row.id}]:[];
  },
  loadContentBlocks: async () => (await rows('content_blocks')).filter(x=>x.is_active!==false)
    .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)),
  loadActivePlatformTerms: async () => (await rows('platform_terms',where('is_active','==',true)))
    .sort((a,b)=>Number(b.version||0)-Number(a.version||0)).slice(0,1),
  loadActivePartnerProgramTerms: async () => (await rows('partner_program_terms',where('is_active','==',true)))
    .sort((a,b)=>Number(b.version||0)-Number(a.version||0)).slice(0,1),
  loadActivePartners: async () => (await rows('partners',where('is_active','==',true)))
    .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)||Number(a.id||0)-Number(b.id||0)),
  loadPartnerBenefits: async p => (await rows('partner_benefits'))
    .filter(x=>p.onlyActive!==true||x.is_active===true)
    .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)),
  // ---------------- Arena Pass admin reporting views ----------------
  loadAllArenaPassPlans: async (p,c) => {
    adminOnly(c);
    const [plans,durations]=await Promise.all([rows('arena_pass_plans'),rows('arena_pass_plan_durations')]);
    return plans.sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0))
      .map(plan=>({...plan,durations:durations.filter(x=>String(x.plan_id)===String(plan.id))
        .sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0))}));
  },
  loadAllArenaPassPerks: async (p,c) => {
    adminOnly(c);
    const [perks,plans]=await Promise.all([rows('arena_pass_perks'),rows('arena_pass_plans')]);
    const byId=new Map(plans.map(x=>[String(x.id),x]));
    return perks.sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0))
      .map(x=>({...x,plan_name:byId.get(String(x.plan_id))?.name??null,tier_key:byId.get(String(x.plan_id))?.tier_key??null}));
  },
  loadAllArenaPassPartnerDeals: async (p,c) => {
    adminOnly(c);
    const [deals,tiers]=await Promise.all([rows('arena_pass_partner_deals'),rows('arena_pass_partner_deal_tiers')]);
    return deals.sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0))
      .map(deal=>({...deal,eligible_plan_ids:tiers.filter(x=>String(x.deal_id)===String(deal.id)).map(x=>x.plan_id)}));
  },
  loadArenaPassSubscribers: async (p,c) => {
    adminOnly(c);
    const [subs,plans,players]=await Promise.all([rows('arena_pass_subscriptions'),rows('arena_pass_plans'),rows('player_profiles')]);
    const planById=new Map(plans.map(x=>[String(x.id),x])),playerById=new Map(players.map(x=>[String(x.id),x]));
    const search=String(p.search||'').trim().toLowerCase(),tierKey=String(p.tierKey||'');
    return subs.filter(sub=>{
      const player=playerById.get(String(sub.player_id)),plan=planById.get(String(sub.plan_id));
      return (!search||String(player?.username||'').toLowerCase().includes(search)
        ||String(player?.user_email||'').toLowerCase().includes(search))&&(!tierKey||String(plan?.tier_key)===tierKey);
    }).sort((a,b)=>Number(b.status==='active')-Number(a.status==='active')
      ||String(b.current_period_end||'').localeCompare(String(a.current_period_end||'')))
      .map(sub=>{
        const player=playerById.get(String(sub.player_id)),plan=planById.get(String(sub.plan_id));
        return {...sub,username:player?.username??null,user_email:player?.user_email??null,
          plan_name:plan?.name??null,tier_key:plan?.tier_key??null,plan_price:plan?.price??null,badge_label:plan?.badge_label??null};
      });
  },
  loadArenaPassCouponAudit: async (p,c) => {
    adminOnly(c);
    const [coupons,players,tournaments]=await Promise.all([rows('pass_coupons'),rows('player_profiles'),rows('tournaments')]);
    const playerById=new Map(players.map(x=>[String(x.id),x])),tournamentById=new Map(tournaments.map(x=>[String(x.id),x]));
    return coupons.sort((a,b)=>String(b.issued_at||'').localeCompare(String(a.issued_at||''))).slice(0,300)
      .map(coupon=>({...coupon,username:playerById.get(String(coupon.player_id))?.username??null,
        user_email:playerById.get(String(coupon.player_id))?.user_email??null,
        used_tournament_title:tournamentById.get(String(coupon.used_tournament_id))?.title??null}));
  },
  // ---------------- support FAQ and comparison-page content ----------------
  loadAllFaqItems: async (p, c) => {
    adminOnly(c);
    return (await rows('support_faq_items')).sort((a, b) =>
      Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0));
  },
  createFaqItem: async (p, c) => {
    adminOnly(c);
    const question = String(p.question || '').trim().slice(0, 300);
    const answer = String(p.answer || '').trim().slice(0, 3000);
    if (!question || !answer) throw new Error('FAQ question and answer are required');
    const all = await rows('support_faq_items');
    const sortOrder = p.sortOrder == null || p.sortOrder === ''
      ? Math.max(0, ...all.map(x => Number(x.sort_order || 0))) + 1 : Number(p.sortOrder);
    if (!Number.isFinite(sortOrder)) throw new Error('Invalid FAQ sort order');
    return { id: await put('support_faq_items', { id: newId(), question, answer, sort_order: sortOrder, is_active: true }) };
  },
  updateFaqItem: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), question = String(p.question || '').trim().slice(0, 300);
    const answer = String(p.answer || '').trim().slice(0, 3000), sortOrder = Number(p.sortOrder || 0);
    if (!Number.isFinite(id) || id <= 0 || !question || !answer || !Number.isFinite(sortOrder)) throw new Error('Invalid FAQ details');
    await patch('support_faq_items', id, { question, answer, sort_order: sortOrder, is_active: !!p.isActive });
    return { ok: true };
  },
  deleteFaqItem: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid FAQ id');
    await patch('support_faq_items', id, { is_active: false });
    return { archived: true };
  },
  loadOtherPlatformsDrawbacks: async p => {
    const records = await rows('other_platforms_drawbacks');
    return records.filter(item => p.onlyActive !== true || item.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertOtherPlatformsDrawback: async (p, c) => {
    adminOnly(c);
    const label = String(p.label || '').trim().slice(0, 180), sortOrder = Number(p.sortOrder || 0);
    if (!label || !Number.isFinite(sortOrder)) throw new Error('Enter a valid comparison item');
    return { id: await put('other_platforms_drawbacks', { id: newId(), label, sort_order: sortOrder, is_active: p.isActive !== false }) };
  },
  updateOtherPlatformsDrawback: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), label = String(p.label || '').trim().slice(0, 180), sortOrder = Number(p.sortOrder || 0);
    if (!Number.isFinite(id) || id <= 0 || !label || !Number.isFinite(sortOrder)) throw new Error('Invalid comparison item');
    await patch('other_platforms_drawbacks', id, { label, sort_order: sortOrder, is_active: !!p.isActive });
    return { ok: true };
  },
  deleteOtherPlatformsDrawback: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid comparison item id');
    await patch('other_platforms_drawbacks', id, { is_active: false });
    return { archived: true };
  },
  loadRecommendedFeatures: async p => {
    const records = await rows('recommended_features');
    return records.filter(item => p.onlyActive !== true || item.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertRecommendedFeature: async (p, c) => {
    adminOnly(c);
    const label = String(p.label || '').trim().slice(0, 180), sortOrder = Number(p.sortOrder || 0);
    if (!label || !Number.isFinite(sortOrder)) throw new Error('Enter a valid feature label');
    return { id: await put('recommended_features', { id: newId(), label, sort_order: sortOrder, is_active: p.isActive !== false }) };
  },
  updateRecommendedFeature: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), label = String(p.label || '').trim().slice(0, 180), sortOrder = Number(p.sortOrder || 0);
    if (!Number.isFinite(id) || id <= 0 || !label || !Number.isFinite(sortOrder)) throw new Error('Invalid feature details');
    await patch('recommended_features', id, { label, sort_order: sortOrder, is_active: !!p.isActive });
    return { ok: true };
  },
  deleteRecommendedFeature: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid feature id');
    await patch('recommended_features', id, { is_active: false });
    return { archived: true };
  },
  // ---------------- notifications, referrals and Arena Pass reads ----------------
  loadNotificationsByPlayer: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    return (await rows('notifications', where('player_id', '==', profile.id)))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, 50);
  },
  markNotificationRead: async (p, c) => {
    const profile = await me(c), id = Number(p.id);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid notification');
    const notification = await one('notifications', id);
    if (!notification || String(notification.player_id) !== String(profile.id)) throw new Error('Notification not found');
    await patch('notifications', id, { is_read: true, read_at: new Date().toISOString() });
    return { ok: true };
  },
  markAllNotificationsRead: async (p, c) => {
    const profile = await me(c);
    if (!profile) return { updated: 0 };
    const notifications = await rows('notifications', where('player_id', '==', profile.id));
    const unread = notifications.filter(n => n.is_read !== true);
    await Promise.all(unread.map(n => patch('notifications', n.id, {
      is_read: true, read_at: new Date().toISOString(),
    })));
    return { updated: unread.length };
  },
  loadMyReferralInfo: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const rewards = await rows('arena_pass_referral_rewards', where('referrer_player_id', '==', profile.id));
    return [{ referral_code: profile.referral_code ?? null, successful_referrals: rewards.length }];
  },
  loadArenaPassPlan: async () => {
    const [plans, durations] = await Promise.all([
      rows('arena_pass_plans', where('is_active', '==', true)),
      rows('arena_pass_plan_durations', where('is_active', '==', true)),
    ]);
    return plans.filter(plan => plan.is_free_tier !== true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
      .map(plan => ({
        ...plan,
        durations: durations.filter(duration => String(duration.plan_id) === String(plan.id))
          .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)),
      }));
  },
  loadMembershipTierPerks: async () => {
    const plans = await rows('arena_pass_plans', where('is_active', '==', true));
    const fields = [
      'id', 'name', 'tier_key', 'badge_label', 'badge_style', 'is_free_tier',
      'daily_withdrawal_cap', 'daily_withdrawal_request_cap', 'sunday_special_join_cap',
      'discount_percent', 'discount_cap', 'monthly_coupon_count', 'monthly_coupon_value',
      'early_access_minutes', 'has_exclusive_tournaments', 'has_leaderboard', 'has_partner_deals',
      'has_priority_notifications', 'has_profile_customization', 'sort_order',
    ];
    return plans.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
      .map(plan => Object.fromEntries(fields.map(field => [field, plan[field] ?? null])));
  },
  loadArenaPassPerks: async p => {
    const perks = await rows('arena_pass_perks', where('is_active', '==', true));
    return perks.filter(perk => !p.planId || String(perk.plan_id) === String(p.planId))
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0));
  },
  loadArenaPassPartnerDeals: async (p, c) => {
    if (!c.uid) return [];
    const planId = Number(p.planId);
    if (!Number.isFinite(planId) || planId <= 0) return [];
    const [deals, tiers] = await Promise.all([
      rows('arena_pass_partner_deals', where('is_active', '==', true)),
      rows('arena_pass_partner_deal_tiers', where('plan_id', '==', planId)),
    ]);
    const dealIds = new Set(tiers.map(tier => String(tier.deal_id)));
    return deals.filter(deal => dealIds.has(String(deal.id)))
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  loadMyArenaPassSubscription: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const subscriptions = await rows('arena_pass_subscriptions', where('player_id', '==', profile.id));
    const subscription = subscriptions.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
    if (!subscription) return [];
    const [plan, entries] = await Promise.all([
      one('arena_pass_plans', subscription.plan_id),
      rows('arena_pass_discounted_entries', where('subscription_id', '==', subscription.id)),
    ]);
    const now = new Date(), monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const usedThisMonth = entries.filter(entry => {
      const value = entry.used_at?.toDate ? entry.used_at.toDate() : new Date(entry.used_at);
      return !Number.isNaN(value.getTime()) && value >= monthStart;
    }).length;
    return [{
      ...subscription,
      plan_name: plan?.name ?? null, tier_key: plan?.tier_key ?? null, plan_price: plan?.price ?? null,
      discount_percent: plan?.discount_percent ?? null, discount_cap: plan?.discount_cap ?? null,
      monthly_coupon_count: plan?.monthly_coupon_count ?? null, monthly_coupon_value: plan?.monthly_coupon_value ?? null,
      early_access_minutes: plan?.early_access_minutes ?? null, badge_label: plan?.badge_label ?? null,
      badge_style: plan?.badge_style ?? null, discounted_entries_per_month: plan?.discounted_entries_per_month ?? null,
      has_exclusive_tournaments: plan?.has_exclusive_tournaments ?? false,
      has_leaderboard: plan?.has_leaderboard ?? false, has_partner_deals: plan?.has_partner_deals ?? false,
      has_priority_notifications: plan?.has_priority_notifications ?? false,
      has_profile_customization: plan?.has_profile_customization ?? false,
      discounted_entries_used_this_month: usedThisMonth,
    }];
  },
  loadMyPassCoupons: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const coupons = await rows('pass_coupons', where('player_id', '==', profile.id));
    const order = (status: string) => status === 'available' ? 0 : status === 'used' ? 1 : 2;
    return coupons.sort((a, b) => order(String(a.status)) - order(String(b.status))
      || String(b.issued_at || '').localeCompare(String(a.issued_at || '')));
  },
  // ---------------- safe store catalog, wishlist and addresses ----------------
  loadStoreCategories: async () => (await rows('store_categories'))
    .filter(category => category.is_active !== false)
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0)),
  loadStoreProducts: async p => {
    const [products, categories, variants] = await Promise.all([
      rows('store_products'), rows('store_categories'), rows('store_product_variants'),
    ]);
    const categoryById = new Map(categories.map(category => [String(category.id), category]));
    const variantsByProduct = new Map<string, any[]>();
    for (const variant of variants.filter(v => v.is_active !== false)) {
      const key = String(variant.product_id);
      variantsByProduct.set(key, [...(variantsByProduct.get(key) || []), variant]);
    }
    return products
      .filter(product => p.onlyActive !== true || (product.is_active === true && product.out_of_stock !== true))
      .filter(product => p.categoryId == null || p.categoryId === '' || String(product.category_id) === String(p.categoryId))
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0))
      .map(product => ({
        ...product,
        category_name: categoryById.get(String(product.category_id))?.name ?? null,
        category_slug: categoryById.get(String(product.category_id))?.slug ?? null,
        variants: (variantsByProduct.get(String(product.id)) || [])
          .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0)),
      }));
  },
  loadStoreProductById: async p => {
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) return [];
    const product = await one('store_products', id);
    if (!product) return [];
    const [category, variants] = await Promise.all([
      one('store_categories', product.category_id),
      rows('store_product_variants', where('product_id', '==', id)),
    ]);
    return [{
      ...product, category_name: category?.name ?? null, category_slug: category?.slug ?? null,
      variants: variants.filter(v => v.is_active !== false)
        .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)),
    }];
  },
  loadStoreProductVariants: async p => {
    const productId = Number(p.productId);
    if (!Number.isFinite(productId) || productId <= 0) return [];
    return (await rows('store_product_variants', where('product_id', '==', productId)))
      .filter(variant => variant.is_active !== false)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  createStoreCategory: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0, 80);
    const slug = String(p.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    if (!name || !slug) throw new Error('Category name and URL slug are required');
    if ((await rows('store_categories', where('slug', '==', slug))).length) throw new Error('Category slug already exists');
    return { id: await put('store_categories', {
      id: newId(), name, slug, image_url: p.imageUrl || null, sort_order: Number(p.sortOrder || 0), is_active: true,
    }) };
  },
  updateStoreCategory: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 80);
    const slug = String(p.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || !name || !slug) throw new Error('Invalid category details');
    const matches = await rows('store_categories', where('slug', '==', slug));
    if (matches.some(item => String(item.id) !== String(id))) throw new Error('Category slug already exists');
    await patch('store_categories', id, {
      name, slug, image_url: p.imageUrl || null, is_active: !!p.isActive, sort_order: Number(p.sortOrder || 0),
    });
    return { ok: true };
  },
  deleteStoreCategory: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid category id');
    await patch('store_categories', id, { is_active: false });
    return { archived: true };
  },
  createStoreProduct: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0, 140);
    const price = Number(p.price), stock = Number(p.stockQuantity);
    const originalPrice = p.originalPrice == null || p.originalPrice === '' ? null : Number(p.originalPrice);
    const discountPercent = Number(p.discountPercent || 0), rating = Number(p.rating || 0);
    if (!name || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0
      || (originalPrice !== null && (!Number.isFinite(originalPrice) || originalPrice < 0))
      || !Number.isFinite(discountPercent) || !Number.isFinite(rating)) {
      throw new Error('Enter a product name, valid price, and stock quantity');
    }
    const categoryId = p.categoryId == null || p.categoryId === '' ? null : Number(p.categoryId);
    if (categoryId !== null && !(await one('store_categories', categoryId))) throw new Error('Product category not found');
    return { id: await put('store_products', {
      id: newId(), category_id: categoryId, name, description: String(p.description || '').slice(0, 5000),
      image_url: p.imageUrl || null, gallery_urls: Array.isArray(p.galleryUrls) ? p.galleryUrls.slice(0, 10) : [],
      price, original_price: originalPrice,
      discount_percent: Math.max(0, Math.min(100, discountPercent)),
      rating: Math.max(0, Math.min(5, rating)), stock_quantity: stock, out_of_stock: stock === 0,
      is_best_seller: !!p.isBestSeller, is_new_arrival: !!p.isNewArrival,
      is_active: true, sort_order: Number(p.sortOrder || 0),
    }) };
  },
  updateStoreProduct: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 140);
    const price = Number(p.price), stock = Number(p.stockQuantity);
    const originalPrice = p.originalPrice == null || p.originalPrice === '' ? null : Number(p.originalPrice);
    const discountPercent = Number(p.discountPercent || 0), rating = Number(p.rating || 0);
    if (!Number.isFinite(id) || id <= 0 || !name || !Number.isFinite(price) || price < 0
      || !Number.isInteger(stock) || stock < 0
      || (originalPrice !== null && (!Number.isFinite(originalPrice) || originalPrice < 0))
      || !Number.isFinite(discountPercent) || !Number.isFinite(rating)) throw new Error('Invalid product details');
    const categoryId = p.categoryId == null || p.categoryId === '' ? null : Number(p.categoryId);
    if (categoryId !== null && !(await one('store_categories', categoryId))) throw new Error('Product category not found');
    await patch('store_products', id, {
      category_id: categoryId, name, description: String(p.description || '').slice(0, 5000),
      image_url: p.imageUrl || null, gallery_urls: Array.isArray(p.galleryUrls) ? p.galleryUrls.slice(0, 10) : [],
      price, original_price: originalPrice,
      discount_percent: Math.max(0, Math.min(100, discountPercent)),
      rating: Math.max(0, Math.min(5, rating)), stock_quantity: stock,
      out_of_stock: stock === 0 || !!p.outOfStock,
      is_best_seller: !!p.isBestSeller, is_new_arrival: !!p.isNewArrival,
      is_active: !!p.isActive, sort_order: Number(p.sortOrder || 0),
    });
    return { ok: true };
  },
  deleteStoreProduct: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid product id');
    await patch('store_products', id, { is_active: false });
    return { archived: true };
  },
  createStoreProductVariant: async (p, c) => {
    adminOnly(c);
    const productId = Number(p.productId), name = String(p.name || '').trim().slice(0, 100);
    const price = Number(p.price), stock = Number(p.stockQuantity);
    if (!Number.isFinite(productId) || productId <= 0 || !name || !Number.isFinite(price) || price < 0
      || !Number.isInteger(stock) || stock < 0) throw new Error('Invalid product variant');
    if (!(await one('store_products', productId))) throw new Error('Product not found');
    return { id: await put('store_product_variants', {
      id: newId(), product_id: productId, name, options: p.options ?? null, price, stock_quantity: stock,
      is_active: p.isActive !== false, sort_order: Number(p.sortOrder || 0),
    }) };
  },
  updateStoreProductVariant: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 100);
    const price = Number(p.price), stock = Number(p.stockQuantity);
    if (!Number.isFinite(id) || id <= 0 || !name || !Number.isFinite(price) || price < 0
      || !Number.isInteger(stock) || stock < 0) throw new Error('Invalid product variant');
    await patch('store_product_variants', id, {
      name, options: p.options ?? null, price, stock_quantity: stock,
      is_active: !!p.isActive, sort_order: Number(p.sortOrder || 0),
    });
    return { ok: true };
  },
  deleteStoreProductVariant: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid product variant id');
    await patch('store_product_variants', id, { is_active: false });
    return { archived: true };
  },
  setStoreProductStock: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid product id');
    await patch('store_products', id, { out_of_stock: !!p.outOfStock });
    return { ok: true };
  },
  loadMyWishlist: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const [wishlist, products, categories, variants] = await Promise.all([
      rows('player_wishlists', where('player_id', '==', profile.id)),
      rows('store_products'), rows('store_categories'), rows('store_product_variants'),
    ]);
    const categoryById = new Map(categories.map(category => [String(category.id), category]));
    return wishlist.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .map(item => {
        const product = products.find(x => String(x.id) === String(item.product_id));
        if (!product) return null;
        const category = categoryById.get(String(product.category_id));
        return {
          wishlist_id: item.id, player_id: item.player_id, saved_at: item.created_at,
          ...product, category_name: category?.name ?? null, category_slug: category?.slug ?? null,
          variants: variants.filter(v => String(v.product_id) === String(product.id) && v.is_active !== false)
            .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)),
        };
      }).filter(Boolean);
  },
  loadMyWishlistProductIds: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    return (await rows('player_wishlists', where('player_id', '==', profile.id)))
      .map(item => ({ product_id: item.product_id }));
  },
  addToWishlist: async (p, c) => {
    const profile = await me(c);
    const productId = Number(p.productId);
    if (!profile || !Number.isFinite(productId) || productId <= 0) throw new Error('Invalid product');
    const product = await one('store_products', productId);
    if (!product || product.is_active === false) throw new Error('Product is unavailable');
    const id = `${profile.id}_${productId}`;
    const existing = await one('player_wishlists', id);
    if (existing) return { alreadySaved: true };
    await put('player_wishlists', { id, player_id: profile.id, product_id: productId });
    return { ok: true };
  },
  removeFromWishlist: async (p, c) => {
    const profile = await me(c);
    const productId = Number(p.productId);
    if (!profile || !Number.isFinite(productId) || productId <= 0) throw new Error('Invalid product');
    const id = `${profile.id}_${productId}`;
    const existing = await one('player_wishlists', id);
    if (existing && String(existing.player_id) === String(profile.id)) await remove('player_wishlists', id);
    return { ok: true };
  },
  loadMyAddresses: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    return (await rows('store_addresses', where('player_id', '==', profile.id)))
      .sort((a, b) => Number(!!b.is_default) - Number(!!a.is_default)
        || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  },
  createAddress: async (p, c) => {
    const profile = await me(c);
    const fullName = String(p.fullName || '').trim().slice(0, 100);
    const phone = String(p.phone || '').replace(/[^0-9+]/g, '').slice(0, 16);
    const line1 = String(p.line1 || '').trim().slice(0, 200);
    const line2 = String(p.line2 || '').trim().slice(0, 200);
    const city = String(p.city || '').trim().slice(0, 80);
    const state = String(p.state || '').trim().slice(0, 80);
    const pincode = String(p.pincode || '').replace(/\D/g, '').slice(0, 10);
    if (!profile || fullName.length < 2 || phone.replace(/\D/g, '').length < 10
      || !line1 || !city || !state || !/^\d{4,10}$/.test(pincode)) {
      throw new Error('Enter complete, valid delivery address details');
    }
    const id = newId(), addressRef = doc(db, 'store_addresses', String(id));
    const existing = await rows('store_addresses', where('player_id', '==', profile.id));
    const makeDefault = p.isDefault === true || !existing.some(item => item.is_default === true);
    await runTransaction(db, async tx => {
      const existingRefs = existing.map(item => doc(db, 'store_addresses', String(item.id)));
      const existingSnaps = await Promise.all(existingRefs.map(ref => tx.get(ref)));
      const now = new Date().toISOString();
      existingSnaps.forEach((snap, index) => {
        if (makeDefault && snap.exists() && snap.data().is_default === true) {
          tx.update(existingRefs[index], { is_default: false, updated_at: now });
        }
      });
      tx.set(addressRef, {
        id, player_id: profile.id, full_name: fullName, phone, line1, line2, city, state, pincode,
        is_default: makeDefault, created_at: now, updated_at: now,
      });
    });
    return { id };
  },
  updateAddress: async (p, c) => {
    const profile = await me(c);
    const id = Number(p.id);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid address');
    const address = await one('store_addresses', id);
    if (!address || String(address.player_id) !== String(profile.id)) throw new Error('Address not found');
    const phone = String(p.phone || '').replace(/[^0-9+]/g, '').slice(0, 16);
    const pincode = String(p.pincode || '').replace(/\D/g, '').slice(0, 10);
    const updated = {
      full_name: String(p.fullName || '').trim().slice(0, 100), phone,
      line1: String(p.line1 || '').trim().slice(0, 200), line2: String(p.line2 || '').trim().slice(0, 200),
      city: String(p.city || '').trim().slice(0, 80), state: String(p.state || '').trim().slice(0, 80), pincode,
    };
    if (updated.full_name.length < 2 || phone.replace(/\D/g, '').length < 10
      || !updated.line1 || !updated.city || !updated.state || !/^\d{4,10}$/.test(pincode)) {
      throw new Error('Enter complete, valid delivery address details');
    }
    await patch('store_addresses', id, updated);
    return { ok: true };
  },
  deleteAddress: async (p, c) => {
    const profile = await me(c), id = Number(p.id);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid address');
    const address = await one('store_addresses', id);
    if (address && String(address.player_id) === String(profile.id)) await remove('store_addresses', id);
    return { ok: true };
  },
  setDefaultAddress: async (p, c) => {
    const profile = await me(c), id = Number(p.id);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid address');
    const addresses = await rows('store_addresses', where('player_id', '==', profile.id));
    if (!addresses.some(address => String(address.id) === String(id))) throw new Error('Address not found');
    await runTransaction(db, async tx => {
      const refs = addresses.map(address => doc(db, 'store_addresses', String(address.id)));
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const current = snapshots.map((snap, index) => snap.exists()
        ? { ref: refs[index], data: snap.data() } : null).filter(Boolean) as { ref: ReturnType<typeof doc>; data: any }[];
      if (!current.some(item => String(item.data.id) === String(id))) throw new Error('Address not found');
      const now = new Date().toISOString();
      for (const item of current) {
        const shouldDefault = String(item.data.id) === String(id);
        if (!!item.data.is_default !== shouldDefault) {
          tx.update(item.ref, { is_default: shouldDefault, updated_at: now });
        }
      }
    });
    return { ok: true };
  },
  // ---------------- public website content and admin editor ----------------
  updateContentBlock: async (p, c) => {
    adminOnly(c);
    const blockKey = String(p.blockKey || '').trim().slice(0, 80);
    if (!blockKey) throw new Error('Content block key is required');
    const matches = await rows('content_blocks', where('block_key', '==', blockKey), limit(1));
    if (!matches[0]) throw new Error('Content block not found');
    await patch('content_blocks', matches[0].id, {
      title: String(p.title || '').slice(0, 160), subtitle: String(p.subtitle || '').slice(0, 500),
      image_url: p.imageUrl || null, link_url: p.linkUrl || null, is_active: !!p.isActive,
    });
    return { ok: true };
  },
  loadSiteSettings: async () => (await rows('site_settings'))
    .sort((a, b) => Number(a.id || 0) - Number(b.id || 0)).slice(0, 1),
  saveSiteSettings: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid site settings record');
    const values = {
      site_name: String(p.siteName || 'Arena League').slice(0, 100),
      hero_headline: String(p.heroHeadline || '').slice(0, 200),
      hero_subtext: String(p.heroSubtext || '').slice(0, 600),
      hero_primary_cta_label: String(p.heroPrimaryCtaLabel || '').slice(0, 60),
      hero_primary_cta_url: p.heroPrimaryCtaUrl || null,
      hero_secondary_cta_label: String(p.heroSecondaryCtaLabel || '').slice(0, 60),
      hero_secondary_cta_url: p.heroSecondaryCtaUrl || null,
      trust_enabled: !!p.trustEnabled, games_enabled: !!p.gamesEnabled,
      tournaments_enabled: !!p.tournamentsEnabled, featured_enabled: !!p.featuredEnabled,
      partner_enabled: !!p.partnerEnabled, comparison_enabled: !!p.comparisonEnabled,
      faq_enabled: !!p.faqEnabled, footer_text: String(p.footerText || '').slice(0, 1000),
      legal_notice: String(p.legalNotice || '').slice(0, 2000),
      updated_at: new Date().toISOString(),
    };
    const existing = await one('site_settings', id);
    if (existing) await patch('site_settings', id, values);
    else await put('site_settings', { id, ...values, created_at: new Date().toISOString() });
    return { ok: true };
  },
  loadSiteFaqItems: async p => {
    const items = await rows('faq_items');
    return items.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertSiteFaqItem: async (p, c) => {
    adminOnly(c);
    const question = String(p.question || '').trim().slice(0, 300);
    const answer = String(p.answer || '').trim().slice(0, 3000);
    if (!question || !answer) throw new Error('FAQ question and answer are required');
    return { id: await put('faq_items', {
      id: newId(), question, answer, sort_order: Number(p.sortOrder || 0), is_active: p.isActive !== false,
    }) };
  },
  updateSiteFaqItem: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), question = String(p.question || '').trim().slice(0, 300);
    const answer = String(p.answer || '').trim().slice(0, 3000);
    if (!Number.isFinite(id) || id <= 0 || !question || !answer) throw new Error('Invalid FAQ details');
    await patch('faq_items', id, { question, answer, sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive });
    return { ok: true };
  },
  deleteSiteFaqItem: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid FAQ id');
    await patch('faq_items', id, { is_active: false });
    return { archived: true };
  },
  loadSiteGames: async p => {
    const items = await rows('site_games');
    return items.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertSiteGame: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0, 80);
    if (!name) throw new Error('Game name is required');
    return { id: await put('site_games', {
      id: newId(), name, icon: String(p.icon || '').slice(0, 80), image_url: p.imageUrl || null,
      description: String(p.description || '').slice(0, 500), sort_order: Number(p.sortOrder || 0),
      is_active: p.isActive !== false,
    }) };
  },
  updateSiteGame: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || !name) throw new Error('Invalid site game');
    await patch('site_games', id, {
      name, icon: String(p.icon || '').slice(0, 80), image_url: p.imageUrl || null,
      description: String(p.description || '').slice(0, 500), sort_order: Number(p.sortOrder || 0),
      is_active: !!p.isActive,
    });
    return { ok: true };
  },
  deleteSiteGame: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid site game id');
    await patch('site_games', id, { is_active: false });
    return { archived: true };
  },
  loadSocialLinks: async p => {
    const items = await rows('social_links');
    return items.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertSocialLink: async (p, c) => {
    adminOnly(c);
    const platform = String(p.platform || '').trim().slice(0, 40);
    const url = String(p.url || '').trim();
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('Enter a valid social link'); }
    if (!platform || parsed.protocol !== 'https:') throw new Error('Social links must use HTTPS');
    return { id: await put('social_links', {
      id: newId(), platform, url, sort_order: Number(p.sortOrder || 0), is_active: p.isActive !== false,
    }) };
  },
  updateSocialLink: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), platform = String(p.platform || '').trim().slice(0, 40), url = String(p.url || '').trim();
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new Error('Enter a valid social link'); }
    if (!Number.isFinite(id) || id <= 0 || !platform || parsed.protocol !== 'https:') throw new Error('Invalid social link');
    await patch('social_links', id, { platform, url, sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive });
    return { ok: true };
  },
  deleteSocialLink: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid social link id');
    await patch('social_links', id, { is_active: false });
    return { archived: true };
  },
  loadStatTiles: async p => {
    const items = await rows('stat_tiles');
    return items.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertStatTile: async (p, c) => {
    adminOnly(c);
    const value = String(p.value || '').trim().slice(0, 40), label = String(p.label || '').trim().slice(0, 80);
    if (!value || !label) throw new Error('Stat value and label are required');
    return { id: await put('stat_tiles', { id: newId(), value, label, sort_order: Number(p.sortOrder || 0), is_active: p.isActive !== false }) };
  },
  updateStatTile: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), value = String(p.value || '').trim().slice(0, 40), label = String(p.label || '').trim().slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || !value || !label) throw new Error('Invalid stat tile');
    await patch('stat_tiles', id, { value, label, sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive });
    return { ok: true };
  },
  deleteStatTile: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid stat tile id');
    await patch('stat_tiles', id, { is_active: false });
    return { archived: true };
  },
  loadTrustBadges: async p => {
    const items = await rows('trust_badges');
    return items.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertTrustBadge: async (p, c) => {
    adminOnly(c);
    const icon = String(p.icon || '').trim().slice(0, 80), label = String(p.label || '').trim().slice(0, 100);
    if (!icon || !label) throw new Error('Badge icon and label are required');
    return { id: await put('trust_badges', { id: newId(), icon, label, sort_order: Number(p.sortOrder || 0), is_active: p.isActive !== false }) };
  },
  updateTrustBadge: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), icon = String(p.icon || '').trim().slice(0, 80), label = String(p.label || '').trim().slice(0, 100);
    if (!Number.isFinite(id) || id <= 0 || !icon || !label) throw new Error('Invalid trust badge');
    await patch('trust_badges', id, { icon, label, sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive });
    return { ok: true };
  },
  deleteTrustBadge: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid trust badge id');
    await patch('trust_badges', id, { is_active: false });
    return { archived: true };
  },
  // ---------------- community polls and giveaways ----------------
  castPollVote: async (p, c) => {
    const profile = await me(c);
    const pollId = Number(p.pollId), optionId = Number(p.optionId);
    if (!profile || !Number.isFinite(pollId) || pollId <= 0 || !Number.isFinite(optionId) || optionId <= 0) {
      throw new Error('Select a valid poll option');
    }
    const pollRef = doc(db, 'polls', String(pollId));
    const optionRef = doc(db, 'poll_options', String(optionId));
    const voteId = `${pollId}_${c.uid}`;
    const voteRef = doc(db, 'poll_votes', voteId);
    return runTransaction(db, async tx => {
      const [pollSnap, optionSnap, voteSnap] = await Promise.all([
        tx.get(pollRef), tx.get(optionRef), tx.get(voteRef),
      ]);
      if (!pollSnap.exists() || !optionSnap.exists() || Number(optionSnap.data().poll_id) !== pollId) {
        throw new Error('Poll option not found');
      }
      const status = String(pollSnap.data().status || 'open').toLowerCase();
      if (!['open', 'active'].includes(status)) throw new Error('This poll is closed');
      if (voteSnap.exists()) return { alreadyVoted: true };
      const id = newId();
      tx.set(voteRef, {
        id, poll_id: pollId, option_id: optionId, player_id: profile.id,
        player_uid: c.uid, created_at: new Date().toISOString(),
      });
      tx.update(optionRef, { vote_count: Number(optionSnap.data().vote_count || 0) + 1 });
      return { ok: true };
    });
  },
  createCommunityPost: async (p, c) => {
    adminOnly(c);
    const title = String(p.title || '').trim().slice(0, 120);
    const body = String(p.body || '').trim().slice(0, 5000);
    if (!title || !body) throw new Error('Post title and message are required');
    const question = String(p.question || '').trim().slice(0, 300);
    const options = Array.isArray(p.optionTexts)
      ? p.optionTexts.map((x: any) => String(x || '').trim().slice(0, 100)).filter(Boolean).slice(0, 10)
      : [];
    if (question && options.length < 2) throw new Error('A poll needs at least two answer options');
    const postId = newId(), pollId = question ? newId() : null;
    const now = new Date().toISOString();
    await runTransaction(db, async tx => {
      if (pollId !== null) {
        tx.set(doc(db, 'polls', String(pollId)), { id: pollId, question, created_by: c.email, status: 'open', created_at: now });
        options.forEach((option_text: string, index: number) => {
          const optionId = newId();
          tx.set(doc(db, 'poll_options', String(optionId)), {
            id: optionId, poll_id: pollId, option_text, sort_order: index + 1, vote_count: 0, created_at: now,
          });
        });
      }
      tx.set(doc(db, 'community_posts', String(postId)), {
        id: postId, author_email: c.email, author_name: String(p.authorName || c.email.split('@')[0]).slice(0, 80),
        title, body, image_url: p.imageUrl || null, is_pinned: !!p.isPinned,
        is_active: true, poll_id: pollId, created_at: now, updated_at: now,
      });
    });
    return { id: postId, pollId };
  },
  updateCommunityPost: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), title = String(p.title || '').trim().slice(0, 120);
    const body = String(p.body || '').trim().slice(0, 5000);
    if (!Number.isFinite(id) || id <= 0 || !title || !body) throw new Error('Invalid post details');
    await patch('community_posts', id, {
      title, body, image_url: p.imageUrl || null, is_pinned: !!p.isPinned,
    });
    return { ok: true };
  },
  deleteCommunityPost: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid post id');
    await patch('community_posts', id, { is_active: false });
    return { archived: true };
  },
  loadGiveaways: async (p, c) => {
    const profile = await me(c);
    const [giveaways, entries, players] = await Promise.all([
      rows('giveaways'),
      profile ? rows('giveaway_entries', where('player_id', '==', profile.id)) : Promise.resolve([]),
      rows('player_profiles'),
    ]);
    const myEntries = new Set(entries.map(e => String(e.giveaway_id)));
    const playerById = new Map(players.map(player => [String(player.id), player]));
    return giveaways.sort((a, b) => String(a.status || '').localeCompare(String(b.status || ''))
      || String(b.ends_at || '').localeCompare(String(a.ends_at || '')))
      .map(g => ({
        ...g, entry_count: Number(g.entry_count || 0),
        has_entered: myEntries.has(String(g.id)),
        winner_username: playerById.get(String(g.winner_player_id))?.username ?? null,
      }));
  },
  enterGiveaway: async (p, c) => {
    const profile = await me(c);
    const giveawayId = Number(p.giveawayId);
    if (!profile || !Number.isFinite(giveawayId) || giveawayId <= 0) throw new Error('Invalid giveaway');
    const giveawayRef = doc(db, 'giveaways', String(giveawayId));
    const entryId = `${giveawayId}_${c.uid}`;
    const entryRef = doc(db, 'giveaway_entries', entryId);
    return runTransaction(db, async tx => {
      const [giveawaySnap, entrySnap] = await Promise.all([tx.get(giveawayRef), tx.get(entryRef)]);
      if (!giveawaySnap.exists() || String(giveawaySnap.data().status).toLowerCase() !== 'active') {
        throw new Error('This giveaway is not open');
      }
      const rawEnd = giveawaySnap.data().ends_at;
      const endMs = rawEnd?.toDate ? rawEnd.toDate().getTime() : new Date(rawEnd).getTime();
      if (!Number.isFinite(endMs) || endMs <= Date.now()) throw new Error('This giveaway has ended');
      if (entrySnap.exists()) return { alreadyEntered: true };
      const id = newId();
      tx.set(entryRef, {
        id, giveaway_id: giveawayId, player_id: profile.id, player_uid: c.uid,
        created_at: new Date().toISOString(),
      });
      tx.update(giveawayRef, { entry_count: Number(giveawaySnap.data().entry_count || 0) + 1 });
      return { ok: true };
    });
  },
  loadGiveawayEntries: async (p, c) => {
    adminOnly(c);
    const giveawayId = Number(p.giveawayId);
    if (!Number.isFinite(giveawayId) || giveawayId <= 0) throw new Error('Invalid giveaway');
    const [entries, players] = await Promise.all([
      rows('giveaway_entries', where('giveaway_id', '==', giveawayId)), rows('player_profiles'),
    ]);
    const playerById = new Map(players.map(player => [String(player.id), player]));
    return entries.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
      .map(entry => ({
        ...entry, username: playerById.get(String(entry.player_id))?.username ?? null,
        avatar_url: playerById.get(String(entry.player_id))?.avatar_url ?? null,
      }));
  },
  createGiveaway: async (p, c) => {
    adminOnly(c);
    const title = String(p.title || '').trim().slice(0, 120);
    const endsAt = new Date(p.endsAt);
    if (!title || Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= Date.now()) {
      throw new Error('Enter a title and a future end date');
    }
    return { id: await put('giveaways', {
      id: newId(), title, description: String(p.description || '').slice(0, 2000),
      prize: String(p.prize || '').slice(0, 500), image_url: p.imageUrl || null,
      ends_at: endsAt.toISOString(), status: 'active', entry_count: 0, created_by: c.email,
    }) };
  },
  updateGiveaway: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), title = String(p.title || '').trim().slice(0, 120);
    const endsAt = new Date(p.endsAt);
    if (!Number.isFinite(id) || id <= 0 || !title || Number.isNaN(endsAt.getTime())) throw new Error('Invalid giveaway details');
    await patch('giveaways', id, {
      title, description: String(p.description || '').slice(0, 2000),
      prize: String(p.prize || '').slice(0, 500), image_url: p.imageUrl || null,
      ends_at: endsAt.toISOString(),
    });
    return { ok: true };
  },
  deleteGiveaway: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid giveaway id');
    await patch('giveaways', id, { status: 'cancelled' });
    return { cancelled: true };
  },
  selectGiveawayWinner: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), winnerId = Number(p.winnerPlayerId);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(winnerId) || winnerId <= 0) throw new Error('Invalid winner selection');
    const [giveaway, entries] = await Promise.all([
      one('giveaways', id), rows('giveaway_entries', where('giveaway_id', '==', id)),
    ]);
    if (!giveaway || giveaway.status === 'cancelled' || giveaway.status === 'ended') throw new Error('Giveaway cannot be closed');
    if (!entries.some(e => String(e.player_id) === String(winnerId))) throw new Error('Selected player did not enter this giveaway');
    const now = new Date().toISOString();
    await patch('giveaways', id, { status: 'ended', winner_player_id: winnerId, announced_at: now });
    await put('notifications', {
      id: newId(), player_id: winnerId, title: 'You won a giveaway!',
      message: `Congratulations! You have been selected as the winner of "${giveaway.title}".`, type: 'success',
    });
    for (const entry of entries.filter(e => String(e.player_id) !== String(winnerId))) {
      await put('notifications', {
        id: newId(), player_id: entry.player_id, title: 'Giveaway winner announced',
        message: `The giveaway "${giveaway.title}" has ended. Check out the winner!`, type: 'info',
      });
    }
    return { id, title: giveaway.title, winner_player_id: winnerId };
  },
  // ---------------- player support and public help ----------------
  loadActiveFaqItems: async () => (await rows('support_faq_items', where('is_active', '==', true)))
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id || 0) - Number(b.id || 0)),
  loadContactInfo: async () => (await rows('contact_info'))
    .sort((a, b) => Number(a.id || 0) - Number(b.id || 0)).slice(0, 1),
  createMyConversation: async (p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Create your player profile before contacting support');
    const existing = await rows('support_conversations', where('player_id', '==', profile.id), limit(1));
    if (existing[0]) return [existing[0]];
    const now = new Date().toISOString();
    const conversation = {
      id: profile.id, player_id: profile.id, status: 'bot',
      last_message_preview: null, last_message_at: now,
      admin_unread_count: 0, player_unread_count: 0,
      created_at: now, updated_at: now,
    };
    await put('support_conversations', conversation);
    return [conversation];
  },
  loadAllConversations: async (p, c) => {
    adminOnly(c);
    const [conversations, players] = await Promise.all([rows('support_conversations'), rows('player_profiles')]);
    const playerById = new Map(players.map(player => [String(player.id), player]));
    return conversations
      .filter(conversation => !p.status || String(conversation.status) === String(p.status))
      .sort((a, b) => String(b.last_message_at || '').localeCompare(String(a.last_message_at || '')))
      .map(conversation => {
        const player = playerById.get(String(conversation.player_id));
        return {
          ...conversation, username: player?.username ?? null,
          user_email: player?.user_email ?? null, avatar_url: player?.avatar_url ?? null,
        };
      });
  },
  loadConversationById: async (p, c) => {
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    const conversation = await one('support_conversations', id);
    if (!conversation) return [];
    const profile = await me(c);
    if (!c.isAdmin && (!profile || String(conversation.player_id) !== String(profile.id))) {
      throw new Error('You do not have access to this conversation');
    }
    const player = await one('player_profiles', conversation.player_id);
    return [{
      ...conversation, username: player?.username ?? null,
      user_email: player?.user_email ?? null, avatar_url: player?.avatar_url ?? null,
    }];
  },
  markConversationReadByAdmin: async (p, c) => {
    adminOnly(c);
    const id = Number(p.conversationId);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    await patch('support_conversations', id, { admin_unread_count: 0 });
    return { ok: true };
  },
  assignConversationAdmin: async (p, c) => {
    adminOnly(c);
    const id = Number(p.conversationId);
    const adminEmail = String(p.adminEmail || c.email).trim().toLowerCase();
    if (!Number.isFinite(id) || id <= 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new Error('Invalid conversation or administrator email');
    }
    const conversation = await one('support_conversations', id);
    if (!conversation) throw new Error('Conversation not found');
    if (conversation.assigned_admin_email) return { ok: true, alreadyAssigned: true };
    await patch('support_conversations', id, { assigned_admin_email: adminEmail });
    return { ok: true };
  },
  escalateConversation: async (p, c) => {
    const profile = await me(c);
    const id = Number(p.conversationId);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    const conversation = await one('support_conversations', id);
    if (!conversation || String(conversation.player_id) !== String(profile.id)) throw new Error('Conversation not found');
    await patch('support_conversations', id, { status: 'awaiting_agent', resolved_at: null });
    return { ok: true };
  },
  loadMyConversation: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    return rows('support_conversations', where('player_id', '==', profile.id), limit(1));
  },
  loadMessagesByConversation: async (p, c) => {
    const conversationId = Number(p.conversationId);
    if (!Number.isFinite(conversationId) || conversationId <= 0) throw new Error('Invalid conversation');
    const conversation = await one('support_conversations', conversationId);
    if (!conversation) return [];
    const profile = await me(c);
    if (!c.isAdmin && (!profile || String(conversation.player_id) !== String(profile.id))) {
      throw new Error('You do not have access to this conversation');
    }
    return (await rows('support_messages', where('conversation_id', '==', conversationId)))
      .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''))
        || Number(a.id || 0) - Number(b.id || 0));
  },
  sendPlayerMessage: async (p, c) => {
    const profile = c.isAdmin ? null : await me(c);
    if (!c.isAdmin && !profile) throw new Error('Player profile required');
    const conversationId = Number(p.conversationId);
    const body = String(p.body || '').trim().slice(0, 4000);
    if (!Number.isFinite(conversationId) || conversationId <= 0 || !body) throw new Error('Enter a message');
    const conversationRef = doc(db, 'support_conversations', String(conversationId));
    const messageId = newId();
    const messageRef = doc(db, 'support_messages', String(messageId));
    return runTransaction(db, async tx => {
      const conversationSnap = await tx.get(conversationRef);
      if (!conversationSnap.exists()) throw new Error('Conversation not found');
      const current = conversationSnap.data();
      if (!c.isAdmin && String(current.player_id) !== String(profile!.id)) {
        throw new Error('You do not have access to this conversation');
      }
      // Player-generated FAQ replies are labelled as bot messages; system messages
      // can only be emitted by an authenticated administrator.
      const requestedType = String(p.senderType || 'player');
      const senderType = c.isAdmin
        ? (requestedType === 'system' ? 'system' : 'admin')
        : (requestedType === 'bot' ? 'bot' : 'player');
      const senderLabel = c.isAdmin
        ? String(p.senderLabel || (senderType === 'system' ? 'Arena System' : 'Arena Support')).slice(0, 60)
        : (senderType === 'bot' ? 'Support Bot' : String(profile!.username || 'Player').slice(0, 60));
      const now = new Date().toISOString();
      tx.set(messageRef, {
        id: messageId, conversation_id: conversationId, sender_type: senderType,
        sender_label: senderLabel, body, created_at: now,
      });
      tx.update(conversationRef, senderType === 'player' ? {
        last_message_preview: body.slice(0, 180), last_message_at: now,
        admin_unread_count: Number(current.admin_unread_count || 0) + 1, updated_at: now,
      } : {
        last_message_preview: body.slice(0, 180), last_message_at: now,
        player_unread_count: Number(current.player_unread_count || 0) + 1, updated_at: now,
      });
      return { id: messageId, ok: true };
    });
  },
  markConversationReadByPlayer: async (p, c) => {
    const profile = await me(c);
    const id = Number(p.conversationId);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    const conversation = await one('support_conversations', id);
    if (!conversation || String(conversation.player_id) !== String(profile.id)) throw new Error('Conversation not found');
    await patch('support_conversations', id, { player_unread_count: 0 });
    return { ok: true };
  },
  reopenConversationToBot: async (p, c) => {
    const profile = await me(c);
    const id = Number(p.conversationId);
    if (!profile || !Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    const conversation = await one('support_conversations', id);
    if (!conversation || String(conversation.player_id) !== String(profile.id)) throw new Error('Conversation not found');
    await patch('support_conversations', id, { status: 'bot', resolved_at: null });
    return { ok: true };
  },
  resolveConversation: async (p, c) => {
    adminOnly(c);
    const id = Number(p.conversationId);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid conversation');
    await patch('support_conversations', id, { status: 'resolved', resolved_at: new Date().toISOString() });
    return { ok: true };
  },
  // ---------------- no-payment tournament slot holds and booking ----------------
  lockSlots: async (p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Create your player profile before selecting a slot');
    const tournamentId = Number(p.tournamentId);
    const requestedSlots: number[] = Array.isArray(p.slotNumbers)
      ? [...new Set<number>((p.slotNumbers as unknown[]).map(value => Number(value)))]
      : [];
    const slots = requestedSlots;
    if (!Number.isFinite(tournamentId) || tournamentId <= 0 || !slots.length || slots.length > 30
      || slots.some((n: number) => !Number.isInteger(n) || n <= 0)) throw new Error('Select valid tournament slots');
    const tournamentRef = doc(db, 'public_tournaments', String(tournamentId));
    const profileRef = doc(db, 'player_profiles', String(profile.id));
    // Keep a compatibility read for older registrations with legacy document IDs.
    const existingRegistrations = await rows('registrations', where('tournament_id', '==', tournamentId));
    const registrationRefs = slots.map(slot => doc(db, 'registrations', `${tournamentId}_${slot}`));
    const lockRefs = slots.map(slot => doc(db, 'slot_locks', `${tournamentId}_${slot}`));
    return runTransaction(db, async tx => {
      const [tournamentSnap, profileSnap, ...slotSnapshots] = await Promise.all([
        tx.get(tournamentRef), tx.get(profileRef),
        ...registrationRefs.map(ref => tx.get(ref)),
        ...lockRefs.map(ref => tx.get(ref)),
      ]);
      const registrationSnaps = slotSnapshots.slice(0, slots.length);
      const lockSnaps = slotSnapshots.slice(slots.length);
      if (!tournamentSnap.exists() || !['upcoming', 'live'].includes(tournamentSnap.data().status)) {
        throw new Error('This tournament is not accepting bookings');
      }
      if (!profileSnap.exists() || profileSnap.data().status !== 'active') throw new Error('Player account is not active');
      const tournament = tournamentSnap.data();
      const category = String(tournament.category || 'open').toLowerCase();
      if (Number(tournament.entry_fee || 0) !== 0 || Number(tournament.entry_coins || 0) !== 0
        || tournament.is_sunday_special === true
        || !['open', 'normal', 'standard', 'free'].includes(category)) {
        throw new Error('Firebase Spark supports free standard tournaments only. Paid, coin-entry and restricted bookings are paused so wallet funds cannot be deducted insecurely.');
      }
      const capacity = Number(tournament.max_participants || 0);
      const now = Date.now();
      const expires = Timestamp.fromDate(new Date(now + 5 * 60 * 1000));
      const locked: number[] = [];
      slots.forEach((slot, index) => {
        if (capacity > 0 && slot > capacity) return;
        if (registrationSnaps[index].exists()
          || existingRegistrations.some(r => Number(r.slot_number) === slot)) return;
        const old = lockSnaps[index].exists() ? lockSnaps[index].data() : null;
        const oldExpiry = old?.expires_at?.toDate
          ? old.expires_at.toDate().getTime()
          : new Date(old?.expires_at || 0).getTime();
        if (old && oldExpiry > now && String(old.locked_by_player_id) !== String(profile.id)) return;
        tx.set(lockRefs[index], {
          id: old?.id ?? newId(), tournament_id: tournamentId, slot_number: slot,
          locked_by_player_id: profile.id, expires_at: expires,
          created_at: old?.created_at || new Date().toISOString(), updated_at: new Date().toISOString(),
        });
        locked.push(slot);
      });
      return locked.map(slot_number => ({ slot_number }));
    });
  },
  releaseSlotLocks: async (p, c) => {
    const profile = await me(c);
    if (!profile) return { released: 0 };
    const tournamentId = Number(p.tournamentId);
    if (!Number.isFinite(tournamentId) || tournamentId <= 0) throw new Error('Invalid tournament');
    const requestedSlots: number[] = Array.isArray(p.slotNumbers)
      ? (p.slotNumbers as unknown[])
          .map((value: unknown) => Number(value))
          .filter((value: number) => Number.isInteger(value) && value > 0)
      : [];
    const wanted: number[] | null = requestedSlots.length
      ? [...new Set<number>(requestedSlots)]
      : null;
    const locks = await rows('slot_locks', where('tournament_id', '==', tournamentId), where('locked_by_player_id', '==', profile.id));
    const targets = locks.filter(l => !wanted || wanted.includes(Number(l.slot_number)));
    return runTransaction(db, async tx => {
      const refs = targets.map(l => doc(db, 'slot_locks', `${tournamentId}_${l.slot_number}`));
      const snaps = await Promise.all(refs.map(ref => tx.get(ref)));
      let released = 0;
      snaps.forEach((snap, i) => {
        if (snap.exists() && String(snap.data().locked_by_player_id) === String(profile.id)) {
          tx.delete(refs[i]); released++;
        }
      });
      return { released };
    });
  },
  confirmPaidSlotBooking: async () => {
    throw new Error('Wallet-paid and coin-entry tournaments are paused in the Firebase Spark edition. No wallet money or coins will be deducted.');
  },
  confirmFreeSlotBooking: async (p, c) => {
    const profile = await me(c);
    if (!profile || profile.status !== 'active') throw new Error('Active player profile required');
    const tournamentId = Number(p.tournamentId), slotNumber = Number(p.slotNumber);
    const inGameName = String(p.inGameName || profile.username || '').trim().slice(0, 32);
    const teamIndex = p.teamIndex == null || p.teamIndex === '' ? null : Number(p.teamIndex);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0 || !Number.isInteger(slotNumber) || slotNumber <= 0
      || inGameName.length < 2 || (teamIndex !== null && (!Number.isInteger(teamIndex) || teamIndex < 0))) {
      throw new Error('Enter a valid slot, team, and in-game name');
    }
    const tournamentRef = doc(db, 'public_tournaments', String(tournamentId));
    const profileRef = doc(db, 'player_profiles', String(profile.id));
    const lockRef = doc(db, 'slot_locks', `${tournamentId}_${slotNumber}`);
    const registrationRef = doc(db, 'registrations', `${tournamentId}_${slotNumber}`);
    const existingRegistrations = await rows('registrations', where('tournament_id', '==', tournamentId));
    return runTransaction(db, async tx => {
      const [tournamentSnap, profileSnap, lockSnap, registrationSnap] = await Promise.all([
        tx.get(tournamentRef), tx.get(profileRef), tx.get(lockRef), tx.get(registrationRef),
      ]);
      if (!tournamentSnap.exists()) throw new Error('Tournament not found');
      if (!profileSnap.exists() || profileSnap.data().status !== 'active') throw new Error('Player account is not active');
      const tournament = tournamentSnap.data();
      const category = String(tournament.category || 'open').toLowerCase();
      if (!['upcoming', 'live'].includes(tournament.status)) throw new Error('Tournament is not open for booking');
      if (Number(tournament.entry_fee || 0) !== 0 || Number(tournament.entry_coins || 0) !== 0
        || tournament.is_sunday_special === true
        || !['open', 'normal', 'standard', 'free'].includes(category)) {
        throw new Error('This booking path supports only standard free tournaments. Paid, coin-entry, and restricted tournaments are disabled.');
      }
      const capacity = Number(tournament.max_participants || 0);
      if (capacity > 0 && slotNumber > capacity) throw new Error('Slot number is outside the tournament capacity');
      if (!lockSnap.exists() || String(lockSnap.data().locked_by_player_id) !== String(profile.id)) {
        throw new Error('Your slot hold has expired. Select the slot again.');
      }
      const expiry = lockSnap.data().expires_at?.toDate
        ? lockSnap.data().expires_at.toDate().getTime()
        : new Date(lockSnap.data().expires_at || 0).getTime();
      if (!Number.isFinite(expiry) || expiry <= Date.now()) throw new Error('Your slot hold has expired. Select the slot again.');
      if (registrationSnap.exists() || existingRegistrations.some(r => Number(r.slot_number) === slotNumber)) {
        throw new Error('This slot has already been booked');
      }
      if (capacity > 0 && existingRegistrations.length >= capacity) throw new Error('This tournament is full');
      if (existingRegistrations.some(r => String(r.player_id) === String(profile.id))) {
        throw new Error('You have already joined this tournament');
      }
      const id = newId();
      const now = new Date().toISOString();
      tx.set(registrationRef, {
        id, tournament_id: tournamentId, player_id: profile.id, slot_number: slotNumber,
        team_index: teamIndex,
        team_slot: p.teamSlot == null ? null : String(p.teamSlot).slice(0, 20),
        in_game_name: inGameName, booked_by_player_id: profile.id, amount_paid: 0,
        registered_at: now, created_at: now, updated_at: now,
      });
      tx.set(doc(db,'tournament_room_access',`${tournamentId}_${c.uid}`),{
        id:`${tournamentId}_${c.uid}`,tournament_id:tournamentId,player_id:profile.id,
        player_uid:c.uid,registration_id:`${tournamentId}_${slotNumber}`,
      });
      tx.delete(lockRef);
      return [{ success: true, registration_id: id }];
    });
  },
  // ---------------- admin catalog management ----------------
  loadAllGames: async (p, c) => {
    adminOnly(c);
    return (await rows('games')).sort((a, b) =>
      Number(a.sort_order || 0) - Number(b.sort_order || 0) || String(a.name).localeCompare(String(b.name)));
  },
  createGame: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0, 80);
    const slug = String(p.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    if (name.length < 2 || slug.length < 2) throw new Error('Enter a valid game name and URL slug');
    const duplicate = await rows('games', where('slug', '==', slug), limit(1));
    if (duplicate.length) throw new Error('A game with this slug already exists');
    return { id: await put('games', {
      id: newId(), name, slug, icon_url: p.iconUrl || null, banner_url: p.bannerUrl || null,
      description: p.description || null, is_active: true, sort_order: Number(p.sortOrder || 0),
    }) };
  },
  updateGame: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 80);
    const slug = String(p.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || name.length < 2 || slug.length < 2) throw new Error('Invalid game details');
    const duplicate = await rows('games', where('slug', '==', slug), limit(2));
    if (duplicate.some(g => String(g.id) !== String(id))) throw new Error('A game with this slug already exists');
    await patch('games', id, {
      name, slug, icon_url: p.iconUrl || null, banner_url: p.bannerUrl || null,
      description: p.description || null, is_active: !!p.isActive, sort_order: Number(p.sortOrder || 0),
    });
    return { ok: true };
  },
  deleteGame: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid game id');
    await patch('games', id, { is_active: false });
    return { archived: true };
  },
  loadAllGameModes: async (p, c) => {
    adminOnly(c);
    const [modes, games] = await Promise.all([rows('game_modes'), rows('games')]);
    const names = new Map(games.map(g => [String(g.id), g.name]));
    return modes.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || String(a.name).localeCompare(String(b.name)))
      .filter(m => !p.gameId || String(m.game_id) === String(p.gameId))
      .map(m => ({ ...m, game_name: names.get(String(m.game_id)) ?? null }));
  },
  createGameMode: async (p, c) => {
    adminOnly(c);
    const gameId = Number(p.gameId), teamSize = Number(p.teamSize), name = String(p.name || '').trim().slice(0, 80);
    if (!Number.isFinite(gameId) || gameId <= 0 || !Number.isInteger(teamSize) || teamSize < 1 || teamSize > 100 || name.length < 2) {
      throw new Error('Enter a valid game, mode name, and team size');
    }
    if (!(await one('games', gameId))) throw new Error('Selected game does not exist');
    return { id: await put('game_modes', {
      id: newId(), game_id: gameId, name, icon_url: p.iconUrl || null, team_size: teamSize,
      sort_order: Number(p.sortOrder || 0), is_active: true,
    }) };
  },
  updateGameMode: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), gameId = Number(p.gameId), teamSize = Number(p.teamSize);
    const name = String(p.name || '').trim().slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(gameId) || gameId <= 0
      || !Number.isInteger(teamSize) || teamSize < 1 || teamSize > 100 || name.length < 2) {
      throw new Error('Invalid game mode details');
    }
    if (!(await one('games', gameId))) throw new Error('Selected game does not exist');
    await patch('game_modes', id, {
      game_id: gameId, name, icon_url: p.iconUrl || null, team_size: teamSize,
      sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive,
    });
    return { ok: true };
  },
  deleteGameMode: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid game mode id');
    await patch('game_modes', id, { is_active: false });
    return { archived: true };
  },
  loadTournamentCategories: async p => {
    const categories = await rows('tournament_categories');
    return categories.filter(x => p.onlyActive !== true || x.is_active === true)
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  },
  insertTournamentCategory: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0, 80);
    if (name.length < 2) throw new Error('Category name is required');
    return { id: await put('tournament_categories', {
      id: newId(), name, description: p.description || null, schedule_text: p.scheduleText || null,
      prize_pool: Number(p.prizePool || 0), entry_fee: Number(p.entryFee || 0),
      fair_play_badge: p.fairPlayBadge || null, icon: p.icon || null,
      sort_order: Number(p.sortOrder || 0), is_active: p.isActive !== false,
    }) };
  },
  updateTournamentCategory: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), name = String(p.name || '').trim().slice(0, 80);
    if (!Number.isFinite(id) || id <= 0 || name.length < 2) throw new Error('Invalid category details');
    await patch('tournament_categories', id, {
      name, description: p.description || null, schedule_text: p.scheduleText || null,
      prize_pool: Number(p.prizePool || 0), entry_fee: Number(p.entryFee || 0),
      fair_play_badge: p.fairPlayBadge || null, icon: p.icon || null,
      sort_order: Number(p.sortOrder || 0), is_active: !!p.isActive,
    });
    return { ok: true };
  },
  deleteTournamentCategory: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid category id');
    await patch('tournament_categories', id, { is_active: false });
    return { archived: true };
  },
  loadTournamentSchedules: async (p, c) => {
    adminOnly(c);
    const [schedules, games, modes] = await Promise.all([rows('tournament_schedules'), rows('games'), rows('game_modes')]);
    const gameById = new Map(games.map(g => [String(g.id), g]));
    const modeById = new Map(modes.map(m => [String(m.id), m]));
    return schedules.sort((a, b) => Number(!!b.is_active) - Number(!!a.is_active)
      || String(a.daily_time || '').localeCompare(String(b.daily_time || '')))
      .map(s => ({
        ...s,
        game_name: gameById.get(String(s.game_id))?.name ?? null,
        mode_name: modeById.get(String(s.mode_id))?.name ?? null,
        team_size: modeById.get(String(s.mode_id))?.team_size ?? 1,
      }));
  },
  createTournamentSchedule: async (p, c) => {
    adminOnly(c);
    const gameId = Number(p.gameId), modeId = p.modeId == null || p.modeId === '' ? null : Number(p.modeId);
    const maxParticipants = Number(p.maxParticipants);
    const time = String(p.dailyTime || '');
    if (!Number.isFinite(gameId) || gameId <= 0 || !Number.isInteger(maxParticipants) || maxParticipants < 1
      || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) throw new Error('Invalid tournament schedule details');
    if (!(await one('games', gameId))) throw new Error('Selected game does not exist');
    if (modeId !== null && !(await one('game_modes', modeId))) throw new Error('Selected game mode does not exist');
    return { id: await put('tournament_schedules', {
      id: newId(), game_id: gameId, mode_id: modeId, title_template: String(p.titleTemplate || '').trim().slice(0, 100),
      daily_time: time, max_participants: maxParticipants, prize_pool: Number(p.prizePool || 0),
      rules: p.rules || null, banner_url: p.bannerUrl || null, is_featured: !!p.isFeatured,
      sunday_special_on_sunday: !!p.sundaySpecialOnSunday, entry_coins: Number(p.entryCoins || 0),
      sunday_entry_coins: Number(p.sundayEntryCoins || 0), reserve_all_slots: !!p.reserveAllSlots, is_active: p.isActive !== false,
    }) };
  },
  updateTournamentSchedule: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), gameId = Number(p.gameId), modeId = p.modeId == null || p.modeId === '' ? null : Number(p.modeId);
    const maxParticipants = Number(p.maxParticipants), time = String(p.dailyTime || '');
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(gameId) || gameId <= 0
      || !Number.isInteger(maxParticipants) || maxParticipants < 1
      || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) throw new Error('Invalid schedule details');
    if (!(await one('games', gameId))) throw new Error('Selected game does not exist');
    if (modeId !== null && !(await one('game_modes', modeId))) throw new Error('Selected game mode does not exist');
    await patch('tournament_schedules', id, {
      game_id: gameId, mode_id: modeId, title_template: String(p.titleTemplate || '').trim().slice(0, 100),
      daily_time: time, max_participants: maxParticipants, prize_pool: Number(p.prizePool || 0),
      rules: p.rules || null, banner_url: p.bannerUrl || null, is_featured: !!p.isFeatured,
      sunday_special_on_sunday: !!p.sundaySpecialOnSunday, entry_coins: Number(p.entryCoins || 0),
      sunday_entry_coins: Number(p.sundayEntryCoins || 0), reserve_all_slots: !!p.reserveAllSlots, is_active: !!p.isActive,
    });
    return { ok: true };
  },
  deleteTournamentSchedule: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) throw new Error('Invalid schedule id');
    await patch('tournament_schedules', id, { is_active: false });
    return { archived: true };
  },
  loadLatestAppVersion: async () => (await rows('app_versions'))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, 1),
  loadAppVersions: async (p, c) => {
    adminOnly(c);
    const [versions, confirmations, players] = await Promise.all([
      rows('app_versions'), rows('app_version_confirmations'), rows('player_profiles'),
    ]);
    const counts = new Map<string, number>();
    for (const confirmation of confirmations) {
      const key = String(confirmation.version_id);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return versions.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .map(v => ({ ...v, confirmed_count: counts.get(String(v.id)) || 0, total_players: players.length }));
  },
  createAppVersion: async (p, c) => {
    adminOnly(c);
    const versionLabel = String(p.versionLabel || '').trim().slice(0, 40);
    const downloadUrl = String(p.downloadUrl || '').trim();
    if (!versionLabel) throw new Error('Version label is required');
    let url: URL;
    try { url = new URL(downloadUrl); } catch { throw new Error('Enter a valid HTTPS download link'); }
    if (url.protocol !== 'https:') throw new Error('App download links must use HTTPS');
    const id = await put('app_versions', {
      id: newId(), version_label: versionLabel,
      release_notes: String(p.releaseNotes || '').slice(0, 2000),
      download_url: downloadUrl, created_by: c.email,
    });
    return { id };
  },
  confirmAppVersion: async (p, c) => {
    const profile = await me(c);
    const versionId = Number(p.versionId);
    if (!profile || !Number.isFinite(versionId) || versionId <= 0) throw new Error('Invalid app version');
    if (!(await one('app_versions', versionId))) throw new Error('App version not found');
    const confirmationId = `${versionId}_${profile.id}`;
    if (!(await one('app_version_confirmations', confirmationId))) {
      await put('app_version_confirmations', {
        id: confirmationId, version_id: versionId, player_id: profile.id,
      });
    }
    return { ok: true };
  },
  loadFeaturedTournament: async () => (await rows('featured_tournament'))
    .sort((a, b) => Number(a.id || 0) - Number(b.id || 0)).slice(0, 1),
  saveFeaturedTournament: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), capacity = Number(p.playersCapacity), joined = Number(p.playersJoined);
    if (!Number.isFinite(id) || id <= 0 || !Number.isInteger(capacity) || capacity < 0
      || !Number.isInteger(joined) || joined < 0) throw new Error('Invalid featured tournament details');
    await patch('featured_tournament', id, {
      title: String(p.title || '').slice(0, 100), game_name: String(p.gameName || '').slice(0, 80),
      prize_pool: Number(p.prizePool || 0), entry_fee: Number(p.entryFee || 0),
      players_joined: joined, players_capacity: capacity, starts_at: p.startsAt || null, is_live: !!p.isLive,
    });
    return { ok: true };
  },
  loadDueTournamentSchedules: async (p, c) => {
    adminOnly(c);
    const todayDate = String(p.todayDate || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(todayDate)) throw new Error('Invalid date');
    const [schedules, modes, runs] = await Promise.all([
      rows('tournament_schedules', where('is_active', '==', true)), rows('game_modes'), rows('tournament_schedule_runs'),
    ]);
    const modeById = new Map(modes.map(m => [String(m.id), m]));
    const completed = new Set(runs.filter(r => String(r.run_date).slice(0, 10) === todayDate).map(r => String(r.schedule_id)));
    return schedules.filter(s => !completed.has(String(s.id))).map(s => ({
      id: s.id, reserve_all_slots: !!s.reserve_all_slots, max_participants: s.max_participants,
      team_size: modeById.get(String(s.mode_id))?.team_size ?? 1,
    }));
  },
  generateScheduledTournaments: async (p, c) => {
    adminOnly(c);
    const scheduleId = Number(p.scheduleId);
    const todayDate = String(p.todayDate || '');
    if (!Number.isFinite(scheduleId) || scheduleId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(todayDate)) {
      throw new Error('Invalid schedule or date');
    }
    const runKey = `${scheduleId}_${todayDate}`;
    return runTransaction(db, async tx => {
      const runRef = doc(db, 'tournament_schedule_runs', runKey);
      const scheduleRef = doc(db, 'tournament_schedules', String(scheduleId));
      const existingRun = await tx.get(runRef);
      if (existingRun.exists()) return [];
      const scheduleSnapshot = await tx.get(scheduleRef);
      if (!scheduleSnapshot.exists() || scheduleSnapshot.data().is_active !== true) return [];
      const schedule = scheduleSnapshot.data();
      const time = String(schedule.daily_time || '00:00');
      if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) throw new Error('Schedule has an invalid daily time');
      const sunday = typeof p.isSunday === 'boolean'
        ? p.isSunday
        : new Date(`${todayDate}T12:00:00+05:30`).getUTCDay() === 0;
      const isSundaySpecial = sunday && !!schedule.sunday_special_on_sunday;
      const normalizedTime = time.length === 5 ? `${time}:00` : time;
      const id = newId();
      const tournamentRef = doc(db, 'tournaments', String(id));
      const startTime = new Date(`${todayDate}T${normalizedTime}+05:30`);
      if (Number.isNaN(startTime.getTime())) throw new Error('Invalid tournament start time');
      const now = new Date().toISOString();
      tx.set(tournamentRef, {
        id, game_id: schedule.game_id, mode_id: schedule.mode_id ?? null,
        title: String(schedule.title_template || 'Arena Tournament') + (isSundaySpecial ? ' (Sunday Special)' : ''),
        status: 'upcoming', entry_fee: 0, prize_pool: Number(schedule.prize_pool || 0),
        max_participants: Number(schedule.max_participants || 0), rules: schedule.rules || null,
        banner_url: schedule.banner_url || null, start_time: startTime.toISOString(), end_time: null,
        is_featured: !!schedule.is_featured, is_sunday_special: isSundaySpecial,
        entry_coins: isSundaySpecial ? Number(schedule.sunday_entry_coins || 0) : Number(schedule.entry_coins || 0),
        created_at: now, updated_at: now,
      });
      tx.set(doc(db,'public_tournaments',String(id)),{
        id,game_id:schedule.game_id,mode_id:schedule.mode_id??null,
        title:String(schedule.title_template||'Arena Tournament')+(isSundaySpecial?' (Sunday Special)':''),
        status:'upcoming',entry_fee:0,prize_pool:Number(schedule.prize_pool||0),
        max_participants:Number(schedule.max_participants||0),rules:schedule.rules||null,
        banner_url:schedule.banner_url||null,start_time:startTime.toISOString(),end_time:null,
        is_featured:!!schedule.is_featured,is_sunday_special:isSundaySpecial,
        entry_coins:isSundaySpecial?Number(schedule.sunday_entry_coins||0):Number(schedule.entry_coins||0),
        created_at:now,updated_at:now,
      });
      tx.set(runRef, { id: runKey, schedule_id: scheduleId, run_date: todayDate, tournament_id: id, created_at: now });
      return [{ tournament_id: id }];
    });
  },
  loadDailyQuest: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const now = new Date();
    const today = indiaCalendarDay(0);
    const start = new Date(today.midnightMs - 330 * 60000);
    const end = new Date(start.getTime() + 86400000);
    const isToday = (value: any) => indiaDateKeyForValue(value) === today.key;
    const [quests, registrations, results, matches, coinTransactions, claimRequests] = await Promise.all([
      rows('daily_quests', where('player_id', '==', profile.id)),
      rows('registrations', where('player_id', '==', profile.id)),
      rows('match_results', where('player_id', '==', profile.id)),
      rows('matches', where('updated_at', '>=', start.toISOString()), where('updated_at', '<', end.toISOString())),
      rows('coin_transactions', where('player_id', '==', profile.id)),
      rows('daily_quest_claim_requests', where('player_id', '==', profile.id)),
    ]);
    const todayKey = today.key;
    const todayQuest = quests.find(q => String(q.quest_date).slice(0, 10) === todayKey);
    const lastCheckin = quests.filter(q => q.checked_in === true)
      .sort((a, b) => String(b.quest_date || '').localeCompare(String(a.quest_date || '')))[0];
    const todayMatchIds = new Set(matches.map(m => String(m.id)));
    const resultsToday = results.filter(r => todayMatchIds.has(String(r.match_id)));
    const activeCoins = coinTransactions.filter(t => Number(t.amount) < 0 || !t.expires_at || new Date(t.expires_at).getTime() > now.getTime());
    return [{
      checked_in: !!todayQuest?.checked_in,
      checkin_streak: Number(todayQuest?.checkin_streak ?? lastCheckin?.checkin_streak ?? 0),
      claimed: !!todayQuest?.claimed,
      claim_pending: claimRequests.some(r => String(r.quest_date || '').slice(0, 10) === todayKey && r.status === 'pending'),
      join_count: registrations.filter(r => isToday(r.registered_at)).length,
      win_count: resultsToday.filter(r => Number(r.rank_position) <= 3).length,
      kill_count: resultsToday.reduce((sum, r) => sum + (Number(r.kills) || 0), 0),
      coin_balance: activeCoins.reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
    }];
  },
  claimDailyCheckIn: async (_p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Player profile not found.');
    const today = indiaCalendarDay(0);
    const yesterday = indiaCalendarDay(-1);
    const dayId = String(profile.id) + '_' + today.midnightMs;
    const questRef = doc(db, 'daily_quests', dayId);
    const coinRef = doc(db, 'coin_transactions', dayId + '_checkin');
    const yesterdayRef = doc(db, 'daily_quests', String(profile.id) + '_' + yesterday.midnightMs);
    return runTransaction(db, async tx => {
      const [todayQuest, todayCoin, previousQuest] = await Promise.all([
        tx.get(questRef), tx.get(coinRef), tx.get(yesterdayRef),
      ]);
      if (todayQuest.exists() && todayQuest.data()?.checked_in === true && todayCoin.exists()) {
        return { success: true, alreadyCheckedIn: true, streak: Number(todayQuest.data()?.checkin_streak || 1), coinsAwarded: 0 };
      }
      if (todayQuest.exists() || todayCoin.exists()) {
        throw new Error('Your check-in record needs administrator review. Please contact support; no extra coins were added.');
      }
      const streak = previousQuest.exists() && previousQuest.data()?.checked_in === true
        ? Number(previousQuest.data()?.checkin_streak || 0) + 1 : 1;
      const stamp = serverTimestamp();
      tx.set(questRef, {
        id: dayId, player_id: Number(profile.id), quest_date: today.key, checked_in: true,
        checkin_streak: streak, join_count: 0, win_count: 0, kill_count: 0,
        claimed: false, claimed_at: null, created_at: stamp, updated_at: stamp,
      });
      tx.set(coinRef, {
        id: dayId + '_checkin', player_id: Number(profile.id), type: 'checkin', amount: 10,
        reference_note: 'Daily check-in',
        expires_at: new Date(Date.now() + 28 * 86400000).toISOString(),
        created_at: stamp,
      });
      return { success: true, alreadyCheckedIn: false, streak, coinsAwarded: 10 };
    });
  },
  claimDailyQuestReward: async (_p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Player profile not found.');
    const progress = await dailyQuestProgress(Number(profile.id));
    if (!progress.checkedIn) throw new Error('Check in first to unlock the daily quest reward request.');
    if (!progress.eligible) {
      throw new Error(`Daily quest not complete yet. Join: ${progress.joinCount}/5, top-3 finishes: ${progress.winCount}/5, kills: ${progress.killCount}/15.`);
    }
    const questRef = doc(db, 'daily_quests', progress.dayId);
    const requestRef = doc(db, 'daily_quest_claim_requests', progress.dayId);
    return runTransaction(db, async tx => {
      const [questSnap, requestSnap] = await Promise.all([tx.get(questRef), tx.get(requestRef)]);
      if (!questSnap.exists() || questSnap.data()?.checked_in !== true) throw new Error('Daily check-in not found.');
      if (questSnap.data()?.claimed === true) throw new Error('The 100-coin reward has already been claimed today.');
      if (requestSnap.exists()) {
        const previousStatus = requestSnap.data()?.status;
        if (previousStatus === 'pending') return { success: true, alreadyPending: true };
        if (previousStatus !== 'rejected') throw new Error('This daily reward has already been reviewed.');
        tx.update(requestRef, {
          status: 'pending', join_count: progress.joinCount, win_count: progress.winCount,
          kill_count: progress.killCount, created_at: serverTimestamp(),
        });
        return { success: true, requested: true, resubmitted: true, coinsRequested: 100 };
      }
      tx.set(requestRef, {
        id: progress.dayId, player_id: Number(profile.id), quest_date: progress.questDate,
        status: 'pending', join_count: progress.joinCount, win_count: progress.winCount,
        kill_count: progress.killCount, created_at: serverTimestamp(),
      });
      return { success: true, requested: true, coinsRequested: 100 };
    });
  },
  subscribeArenaPass: async (_p, c) => {
    if (!(await me(c))) throw new Error('Player profile not found.');
    throw new Error('Arena Pass purchases are paused on Firebase Spark because payment and membership activation need trusted server verification.');
  },
  cancelArenaPassSubscription: async (_p, c) => {
    if (!(await me(c))) throw new Error('Player profile not found.');
    throw new Error('Arena Pass subscription changes are temporarily unavailable on the Firebase Spark edition. Contact the administrator for help.');
  },
  loadLeaderboardUnlockStatus: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const created = new Date(profile.created_at);
    const accountAgeDays = Number.isNaN(created.getTime()) ? 0 : Math.max(0, Math.floor((Date.now() - created.getTime()) / 86400000));
    const matchesPlayed = Number(profile.total_matches || 0);
    return [{
      total_matches: matchesPlayed,
      created_at: profile.created_at,
      account_age_days: accountAgeDays,
      unlocked: matchesPlayed >= 5 && accountAgeDays >= 7,
    }];
  },
  loadActiveFreeRegistration: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const registrations = await rows('registrations', where('player_id', '==', profile.id));
    const excludeId = p.excludeTournamentId == null ? null : String(p.excludeTournamentId);
    for (const r of registrations) {
      if (excludeId !== null && String(r.tournament_id) === excludeId) continue;
      const t = await one('public_tournaments', r.tournament_id);
      if (t && !t.is_sunday_special && Number(t.entry_fee || 0) === 0
        && ['upcoming', 'live'].includes(t.status)) {
        return [{ id: r.id, tournament_id: r.tournament_id, title: t.title }];
      }
    }
    return [];
  },
  updateArenaPassPlan: async (p,c) => {
    adminOnly(c);
    const id = Number(p.id);
    const price = Number(p.price), discountPercent = Number(p.discountPercent), discountCap = Number(p.discountCap);
    const monthlyCouponCount = Number(p.monthlyCouponCount), monthlyCouponValue = Number(p.monthlyCouponValue);
    const earlyAccessMinutes = Number(p.earlyAccessMinutes), discountedEntries = Number(p.discountedEntriesPerMonth);
    const dailyWithdrawalCap = Number(p.dailyWithdrawalCap), dailyWithdrawalRequests = Number(p.dailyWithdrawalRequestCap);
    const sundaySpecialJoinCap = Number(p.sundaySpecialJoinCap);
    const name = String(p.name||'').trim().slice(0,100), billingPeriod = String(p.billingPeriod||'').trim().slice(0,40);
    const badgeLabel = p.badgeLabel == null ? null : String(p.badgeLabel).trim().slice(0,60);
    const badgeStyle = String(p.badgeStyle||'');
    if (!Number.isInteger(id) || id <= 0 || !name || !billingPeriod
      || ![price,discountPercent,discountCap,monthlyCouponValue,dailyWithdrawalCap].every(Number.isFinite)
      || price < 0 || discountPercent < 0 || discountPercent > 100 || discountCap < 0 || monthlyCouponValue < 0 || dailyWithdrawalCap < 0
      || ![monthlyCouponCount,earlyAccessMinutes,discountedEntries,dailyWithdrawalRequests,sundaySpecialJoinCap].every(Number.isInteger)
      || [monthlyCouponCount,earlyAccessMinutes,discountedEntries,dailyWithdrawalRequests,sundaySpecialJoinCap].some(n => n < 0)
      || !['gradient-amber-fuchsia','gradient-violet-blue','gradient-amber-rose'].includes(badgeStyle)) {
      throw new Error('Check the Arena Pass tier values and try again.');
    }
    const values = {
      name, price, billing_period: billingPeriod, discount_percent: discountPercent, discount_cap: discountCap,
      monthly_coupon_count: monthlyCouponCount, monthly_coupon_value: monthlyCouponValue,
      early_access_minutes: earlyAccessMinutes, discounted_entries_per_month: discountedEntries,
      badge_label: badgeLabel, badge_style: badgeStyle, is_most_popular: !!p.isMostPopular,
      has_exclusive_tournaments: !!p.hasExclusiveTournaments, has_leaderboard: !!p.hasLeaderboard,
      has_partner_deals: !!p.hasPartnerDeals, has_priority_notifications: !!p.hasPriorityNotifications,
      has_profile_customization: !!p.hasProfileCustomization, is_active: !!p.isActive,
      daily_withdrawal_cap: dailyWithdrawalCap, daily_withdrawal_request_cap: dailyWithdrawalRequests,
      sunday_special_join_cap: sundaySpecialJoinCap, updated_at: new Date().toISOString(),
    };
    const plans = await rows('arena_pass_plans');
    const refs = plans.map(plan => doc(db,'arena_pass_plans',String(plan.id)));
    const index = plans.findIndex(plan => String(plan.id) === String(id));
    if (index < 0) throw new Error('Arena Pass tier not found.');
    await runTransaction(db,async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      if (!snapshots[index]?.exists()) throw new Error('Arena Pass tier no longer exists.');
      snapshots.forEach((snapshot,i) => {
        if (!snapshot.exists()) return;
        if (i === index) tx.update(refs[i],values);
        else if (values.is_most_popular && snapshot.data().is_most_popular === true) {
          tx.update(refs[i],{is_most_popular:false,updated_at:values.updated_at});
        }
      });
    });
    return { ok:true };
  },
  updateArenaPassPlanDuration: async (p,c) => {
    adminOnly(c);
    const id = Number(p.id), price = Number(p.price);
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(price) || price < 0 || typeof p.isActive !== 'boolean') {
      throw new Error('Enter a valid duration price and active status.');
    }
    if (!(await one('arena_pass_plan_durations',id))) throw new Error('Arena Pass duration not found.');
    await patch('arena_pass_plan_durations',id,{price,is_active:p.isActive});
    return { ok:true };
  },
  setTournamentTierEligibility: async (p,c) => {
    adminOnly(c);
    const tournamentId = Number(p.tournamentId);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0) throw new Error('Choose a valid tournament.');
    let tierRows: any[];
    try { tierRows = typeof p.tiers === 'string' ? JSON.parse(p.tiers) : p.tiers; }
    catch { throw new Error('Tier eligibility data is invalid.'); }
    if (!Array.isArray(tierRows) || tierRows.length > 30) throw new Error('Choose a valid set of Arena Pass tiers.');
    const clean = tierRows.map(item => ({
      planId:Number(item?.planId), earlyAccessMinutes:Number(item?.earlyAccessMinutes||0),
    }));
    if (clean.some(item => !Number.isInteger(item.planId) || item.planId <= 0
      || !Number.isInteger(item.earlyAccessMinutes) || item.earlyAccessMinutes < 0 || item.earlyAccessMinutes > 10080)
      || new Set(clean.map(item=>item.planId)).size !== clean.length) {
      throw new Error('Each tier must be unique and have a valid early-access window.');
    }
    const [plans,existing] = await Promise.all([
      rows('arena_pass_plans',where('is_active','==',true)),
      rows('tournament_tier_eligibility',where('tournament_id','==',tournamentId)),
    ]);
    const activePlanIds = new Set(plans.map(plan=>String(plan.id)));
    if (clean.some(item=>!activePlanIds.has(String(item.planId)))) throw new Error('One or more selected Arena Pass tiers are no longer active.');
    const nowAt = new Date().toISOString();
    const existingRefs = existing.map(item=>doc(db,'tournament_tier_eligibility',String(item.id)));
    const planRefs = clean.map(item=>doc(db,'arena_pass_plans',String(item.planId)));
    const legacyRef = doc(db,'tournaments',String(tournamentId));
    const publicRef = doc(db,'public_tournaments',String(tournamentId));
    await runTransaction(db,async tx => {
      const [legacySnapshot,publicSnapshot,...snapshots] = await Promise.all([
        tx.get(legacyRef),tx.get(publicRef),...existingRefs.map(ref=>tx.get(ref)),...planRefs.map(ref=>tx.get(ref)),
      ]);
      if (!legacySnapshot.exists() && !publicSnapshot.exists()) throw new Error('Tournament not found.');
      const eligibilitySnapshots = snapshots.slice(0,existingRefs.length);
      const currentPlanSnapshots = snapshots.slice(existingRefs.length);
      if (currentPlanSnapshots.some(snapshot=>!snapshot.exists() || snapshot.data().is_active !== true)) {
        throw new Error('A selected Arena Pass tier is no longer available.');
      }
      eligibilitySnapshots.forEach((snapshot,index)=>{ if(snapshot.exists()) tx.delete(existingRefs[index]); });
      clean.forEach(item=>{
        const newRecordId = newId();
        tx.set(doc(db,'tournament_tier_eligibility',String(newRecordId)),{
          id:newRecordId,tournament_id:tournamentId,plan_id:item.planId,
          early_access_minutes:item.earlyAccessMinutes,updated_at:nowAt,
        });
      });
      const fields = {
        arena_pass_eligible: clean.length > 0,
        arena_pass_early_access: clean.some(item=>item.earlyAccessMinutes > 0),
        updated_at: nowAt,
      };
      if (legacySnapshot.exists()) tx.update(legacyRef,fields);
      if (publicSnapshot.exists()) tx.update(publicRef,fields);
    });
    return { ok:true };
  },
  loadTournamentTierEligibility: async p => {
    const [plans, eligibility] = await Promise.all([
      rows('arena_pass_plans', where('is_active', '==', true)),
      rows('tournament_tier_eligibility', where('tournament_id', '==', Number(p.tournamentId))),
    ]);
    const byPlan = new Map(eligibility.map(e => [String(e.plan_id), e]));
    return plans.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)).map(plan => {
      const e = byPlan.get(String(plan.id));
      return {
        plan_id: plan.id, tier_key: plan.tier_key, plan_name: plan.name,
        eligibility_id: e?.id ?? null, early_access_minutes: e?.early_access_minutes ?? 0,
        is_eligible: !!e,
      };
    });
  },
  loadCommunityPosts: async (p, c) => {
    const [posts, polls, options, profile] = await Promise.all([
      rows('community_posts'), rows('polls'), rows('poll_options'), me(c),
    ]);
    const votes = profile ? await rows('poll_votes', where('player_id', '==', profile.id)) : [];
    const pollById = new Map(polls.map(x => [String(x.id), x]));
    const optsByPoll = new Map<string, any[]>();
    for (const option of options) {
      const key = String(option.poll_id);
      optsByPoll.set(key, [...(optsByPoll.get(key) || []), option]);
    }
    const countByOption = new Map<string, number>(
      options.map(option => [String(option.id), Number(option.vote_count || 0)])
    );
    const myVotes = new Map<string, any>();
    for (const vote of votes) myVotes.set(String(vote.poll_id), vote);
    const result: any[] = [];
    const orderedPosts = posts.filter(post => post.is_active !== false)
      .sort((a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned)
      || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    for (const post of orderedPosts) {
      const poll = pollById.get(String(post.poll_id));
      const pollOptions = post.poll_id ? (optsByPoll.get(String(post.poll_id)) || [])
        .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)) : [];
      const base = {
        ...post,
        poll_question: poll?.question ?? null,
        poll_status: poll?.status ?? null,
      };
      if (!pollOptions.length) {
        result.push({ ...base, poll_option_id: null, poll_option_text: null, poll_option_sort_order: null, poll_option_vote_count: 0, my_poll_option_id: myVotes.get(String(post.poll_id))?.option_id ?? null });
      } else {
        for (const option of pollOptions) {
          result.push({
            ...base,
            poll_option_id: option.id,
            poll_option_text: option.option_text,
            poll_option_sort_order: option.sort_order,
            poll_option_vote_count: countByOption.get(String(option.id)) || 0,
            my_poll_option_id: myVotes.get(String(post.poll_id))?.option_id ?? null,
          });
        }
      }
    }
    return result;
  },
  loadAllPlayers: async (p, c) => {
    adminOnly(c);
    const q = String(p.search || '').toLowerCase();
    const all = (await rows('player_profiles', orderBy('created_at', 'desc')))
      .filter(r => !q || r.username?.toLowerCase().includes(q) || r.user_email?.toLowerCase().includes(q));
    return all.slice(p.offset ?? 0, (p.offset ?? 0) + (p.limit ?? 20)).map(r => ({ ...r, total_count: all.length }));
  },

  updatePlayerStatus: async (p,c) => {
    adminOnly(c);
    const id = Number(p.id), status = String(p.status||'');
    if (!Number.isInteger(id) || id <= 0 || !['active','suspended'].includes(status)) {
      throw new Error('Choose a valid player status.');
    }
    const profile = await one('player_profiles',id);
    if (!profile) throw new Error('Player profile not found.');
    if (String(profile.user_email||'').toLowerCase() === c.email.toLowerCase()) {
      throw new Error('You cannot suspend your own administrator account.');
    }
    await patch('player_profiles',id,{status});
    return { ok:true };
  },
  // ---------------- wallet (3 buckets) ----------------
  loadWalletByPlayer: async (p, c) => {
    const pr = await me(c); if (!pr) return [];
    return (await rows('wallet_transactions', where('player_id', '==', pr.id), orderBy('created_at', 'desc'), limit(500)))
      .map(r => ({ ...r, counterparty_username: null }));
  },
  loadWalletBalance: async (p, c) => {
    const pr = await me(c); if (!pr) return [{ balance: 0 }];
    const w = (await one('wallets', pr.id)) ?? {};
    const deposit = +w.deposit || 0, winnings = +w.winnings || 0, bonus = +w.bonus || 0;
    // `balance` stays the spendable total so existing screens (header chip, entry checks) keep working.
    return [{ balance: deposit + winnings + bonus, deposit_balance: deposit, winnings_balance: winnings, bonus_balance: bonus, withdrawable: winnings }];
  },
  loadWalletDailyActivity: async (p, c) => {
    const pr = await me(c);
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d; });
    const tx = pr ? await rows('wallet_transactions', where('player_id', '==', pr.id), where('created_at', '>=', days[0].toISOString())) : [];
    return days.map(d => ({
      day: d.toISOString().slice(0, 10),
      total_amount: tx.filter(t => new Date(t.created_at).toDateString() === d.toDateString()).reduce((s, t) => s + (+t.amount || 0), 0),
    }));
  },
  loadWithdrawalEligibility: async (p, c) => {
    const pr = await me(c); if (!pr) return [];
    const eco = (await one('settings', 'economy')) ?? {};
    const capAmt = eco.daily_withdrawal_amount_cap ?? 2000, capCnt = eco.daily_withdrawal_request_cap ?? 2;
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const used = (await rows('wallet_transactions', where('player_id', '==', pr.id), where('type', '==', 'withdrawal'), where('created_at', '>=', start.toISOString())))
      .filter(t => ['pending', 'approved'].includes(t.status));
    const amt = used.reduce((s, t) => s + t.amount, 0);
    return [{ tier_key: 'normal', tier_name: 'Normal', daily_amount_cap: capAmt, daily_request_cap: capCnt, daily_used: used.length,
      daily_amount_used: amt, daily_remaining_requests: Math.max(capCnt - used.length, 0), daily_remaining_amount: Math.max(capAmt - amt, 0), can_withdraw: used.length < capCnt }];
  },
  createWalletRequest: async (p, c) => {
    const profile = await me(c);
    if (!profile || profile.status !== 'active') throw new Error('An active player profile is required.');
    const amount = Math.round(Number(p.amount) * 100) / 100;
    const payoutMethod = String(p.payoutMethod || 'upi');
    if (!Number.isFinite(amount) || amount < 50) throw new Error('Minimum withdrawal amount is ₹50.');
    if (!['upi', 'redeem_code'].includes(payoutMethod)) throw new Error('Choose a supported manual withdrawal method.');
    if (payoutMethod === 'upi' && !String(p.upiId || '').trim()) throw new Error('UPI ID is required.');
    if (payoutMethod === 'redeem_code' && !String(p.gmail || '').trim()) throw new Error('Gmail address is required for a redeem-code withdrawal.');
    const economy = (await one('settings', 'economy')) ?? {};
    const dailyAmountCap = Number(economy.daily_withdrawal_amount_cap ?? 2000);
    const dailyRequestCap = Number(economy.daily_withdrawal_request_cap ?? 2);
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const used = (await rows('wallet_transactions',
      where('player_id', '==', profile.id),
      where('type', '==', 'withdrawal'),
      where('created_at', '>=', dayStart.toISOString())))
      .filter(transaction => ['pending', 'approved'].includes(String(transaction.status)));
    if (used.length >= dailyRequestCap) throw new Error('Daily withdrawal request limit reached.');
    const usedAmount = used.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
    if (usedAmount + amount > dailyAmountCap) throw new Error('Daily withdrawal amount limit reached.');
    const id = newId();
    const requestRef = doc(db, 'wallet_transactions', String(id));
    const walletRef = doc(db, 'wallets', String(profile.id));
    const now = new Date().toISOString();
    const feePercent = Math.max(0, Number(economy.withdrawal_fee_percent || 0));
    const fee = Math.round(amount * feePercent) / 100;
    const minRemaining = Math.max(1, Number(economy.min_balance_after_withdrawal ?? 1));
    await runTransaction(db, async tx => {
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) throw new Error('Your wallet is not ready. Contact the administrator.');
      const winnings = Number(walletSnap.data().winnings || 0);
      if (amount > Math.round((winnings - minRemaining) * 100) / 100) {
        throw new Error('Insufficient withdrawable winnings. Deposits and bonus funds cannot be withdrawn.');
      }
      tx.set(walletRef, {
        winnings: Math.round((winnings - amount) * 100) / 100,
        last_withdrawal_request_id: String(id),
        updated_at: now,
      }, { merge: true });
      tx.set(requestRef, {
        id, player_id: profile.id, type: 'withdrawal', amount, status: 'pending', bucket: 'winnings',
        fee_amount: fee, net_amount: Math.round((amount - fee) * 100) / 100,
        reference_note: p.referenceNote || null,
        upi_id: payoutMethod === 'upi' ? String(p.upiId || '').trim() : null,
        payout_method: payoutMethod, payout_execution: 'manual',
        gmail: payoutMethod === 'redeem_code' ? String(p.gmail || '').trim() : null,
        name: String(p.name || profile.username || '').trim().slice(0, 100),
        email: c.email, cancellable_until: Timestamp.fromDate(new Date(Date.now() + 150 * 60 * 1000)),
        created_at: now, updated_at: now,
      });
    });
    return [{ id }];
  },
  cancelWithdrawalRequest: async (p, c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Player profile not found.');
    const id = String(p.id ?? p.transactionId ?? '');
    if (!id) throw new Error('Withdrawal request not found.');
    const requestRef = doc(db, 'wallet_transactions', id);
    const walletRef = doc(db, 'wallets', String(profile.id));
    return runTransaction(db, async tx => {
      const [requestSnap, walletSnap] = await Promise.all([tx.get(requestRef), tx.get(walletRef)]);
      const requestData = requestSnap.data();
      if (!requestSnap.exists() || !walletSnap.exists() || requestData?.type !== 'withdrawal'
        || requestData.status !== 'pending' || String(requestData.player_id) !== String(profile.id)) {
        throw new Error('This withdrawal request can no longer be cancelled.');
      }
      const expires = requestData.cancellable_until?.toDate
        ? requestData.cancellable_until.toDate().getTime()
        : new Date(requestData.cancellable_until || 0).getTime();
      if (!Number.isFinite(expires) || expires <= Date.now()) throw new Error('The withdrawal cancellation window has passed.');
      tx.update(walletRef, {
        winnings: Math.round((Number(walletSnap.data().winnings || 0) + Number(requestData.amount || 0)) * 100) / 100,
        last_withdrawal_request_id: id,
        updated_at: new Date().toISOString(),
      });
      tx.update(requestRef, { status: 'cancelled', updated_at: new Date().toISOString() });
      return { ok: true };
    });
  },
  completeDueTransfers: async () => [], // Transfers are paused in the Spark edition until a fully atomic transfer flow is deployed.

  // ---------------- deposits: manual UPI on Spark ----------------
  loadDepositModeSetting: async () => [{ id: 'deposit_mode', deposit_mode: 'manual_upi' }],
  updateDepositModeSetting: async (p, c) => {
    adminOnly(c);
    const requestedMode = p.depositMode ?? p.mode ?? 'manual_upi';
    if (requestedMode !== 'manual_upi') {
      throw new Error('Firebase Spark supports manual UPI deposits only. Automatic ZapUPI verification needs a trusted server backend.');
    }
    await put('settings', { id: 'deposit_mode', deposit_mode: 'manual_upi', updated_by: c.email, updated_at: new Date().toISOString() });
  },
  reserveDepositUpi: async () => {
    const settings = (await rows('upi_payment_settings'))
      .filter(setting => setting.is_active === true)
      .sort((a, b) => Number(b.is_primary === true) - Number(a.is_primary === true)
        || Number(a.sort_order || 0) - Number(b.sort_order || 0));
    const selected = settings[0];
    if (!selected?.upi_id) throw new Error('No active manual UPI ID is configured by the administrator.');
    return [{ id: selected.id, upi_id: selected.upi_id, qr_image_url: selected.qr_image_url || null, label: selected.label || null }];
  },
  reserveDepositGateway: async () => {
    throw new Error('Automatic ZapUPI checkout and payment verification are not available on Firebase Spark. Use Manual UPI and wait for admin verification.');
  },
  createDepositRequest: async (p, c) => {
    const profile = await me(c);
    if (!profile || profile.status !== 'active') throw new Error('An active player profile is required.');
    if (p.isManualUpi !== true) throw new Error('Only manual UPI deposits are supported in the Firebase Spark edition.');
    const amount = Math.round(Number(p.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount < 51 || amount > 200000) throw new Error('Deposit must be between ₹51 and ₹2,00,000.');
    const utr = String(p.utrNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (utr.length < 4 || utr.length > 64) throw new Error('Enter a valid UTR/reference number.');
    const payerUpiId = String(p.payerUpiId || '').trim();
    if (!/^[\w.\-]{2,256}@[\w]{2,64}$/.test(payerUpiId)) throw new Error('Enter the UPI ID used to make the payment.');
    const id = `upi_${utr}`;
    if (await one('wallet_transactions', id)) throw new Error('This UTR/reference number has already been submitted.');
    const now = new Date().toISOString();
    const record = {
      id, player_id: profile.id, type: 'deposit', amount, status: 'pending', bucket: 'deposit',
      fee_amount: 0, display_fee_amount: 0, net_amount: amount,
      client_ref: String(p.clientRef || id), deposit_method: 'manual_upi',
      upi_id: String(p.upiId || '').trim(), payer_upi_id: payerUpiId, utr_number: utr,
      reference_note: p.referenceNote ? String(p.referenceNote).slice(0, 160) : null,
      session_expires_at: p.sessionExpiresAt || null, created_at: now, updated_at: now,
    };
    await setDoc(doc(db, 'wallet_transactions', id), record);
    return [{ id, status: 'pending', amount }];
  },
  reviewDepositRequest: async (p, c) => {
    adminOnly(c);
    const id = String(p.id ?? '');
    if (!id) throw new Error('Deposit request not found.');
    const requestRef = doc(db, 'wallet_transactions', id);
    return runTransaction(db, async tx => {
      const requestSnap = await tx.get(requestRef);
      const requestData = requestSnap.data();
      if (!requestSnap.exists() || requestData?.type !== 'deposit' || requestData.status !== 'pending'
        || requestData.deposit_method !== 'manual_upi') {
        throw new Error('This manual UPI deposit is no longer pending.');
      }
      const approve = p.status === 'approved';
      const now = new Date().toISOString();
      if (approve) {
        const walletRef = doc(db, 'wallets', String(requestData.player_id));
        const walletSnap = await tx.get(walletRef);
        const current = walletSnap.exists() ? walletSnap.data() : {};
        const credit = Number(requestData.net_amount ?? requestData.amount);
        if (!Number.isFinite(credit) || credit <= 0) throw new Error('Invalid deposit amount.');
        tx.set(walletRef, {
          deposit: Math.round((Number(current?.deposit || 0) + credit) * 100) / 100,
          updated_at: now,
        }, { merge: true });
      }
      tx.update(requestRef, {
        status: approve ? 'approved' : 'rejected', reviewed_by: c.email, updated_at: now,
      });
      return { ok: true };
    });
  },

  // ---------------- daily quest reward approval (Spark-safe manual review) ----------------
  loadDailyQuestClaims: async (p, c) => {
    adminOnly(c);
    const [claims, players] = await Promise.all([
      rows('daily_quest_claim_requests', orderBy('created_at', 'desc'), limit(200)),
      rows('player_profiles'),
    ]);
    const byId = new Map(players.map(player => [String(player.id), player]));
    return claims.filter(claim => !p.status || claim.status === p.status).map(claim => ({
      ...claim,
      username: byId.get(String(claim.player_id))?.username || 'Player',
      user_email: byId.get(String(claim.player_id))?.user_email || '',
    }));
  },
  reviewDailyQuestClaim: async (p, c) => {
    adminOnly(c);
    const id = String(p.id || '');
    if (!id || !['approved', 'rejected'].includes(String(p.status))) throw new Error('Invalid daily quest review.');
    const claimRef = doc(db, 'daily_quest_claim_requests', id);
    const claimSnap = await getDoc(claimRef);
    if (!claimSnap.exists() || claimSnap.data()?.status !== 'pending') throw new Error('This daily quest request is no longer pending.');
    const claim = claimSnap.data();
    const playerId = Number(claim.player_id);
    if (!Number.isSafeInteger(playerId) || playerId <= 0) throw new Error('Invalid player reference.');
    const approve = p.status === 'approved';
    const progress = approve ? await dailyQuestProgress(playerId) : null;
    if (approve && !progress?.eligible) {
      throw new Error('Current verified records do not meet the daily quest requirements. The 100 coins were not awarded.');
    }
    const questRef = doc(db, 'daily_quests', id);
    const coinRef = doc(db, 'coin_transactions', id + '_daily_quest_100');
    return runTransaction(db, async tx => {
      const [requestSnap, questSnap, coinSnap] = await Promise.all([
        tx.get(claimRef), tx.get(questRef), tx.get(coinRef),
      ]);
      if (!requestSnap.exists() || requestSnap.data()?.status !== 'pending') throw new Error('This request has already been reviewed.');
      if (!questSnap.exists() || questSnap.data()?.claimed === true) throw new Error('The daily quest is already claimed or unavailable.');
      if (approve) {
        if (coinSnap.exists()) throw new Error('A reward ledger entry already exists. No duplicate coins were added.');
        const now = serverTimestamp();
        tx.set(coinRef, {
          id: id + '_daily_quest_100', player_id: playerId, type: 'daily_quest',
          amount: 100, reference_note: 'Daily Quest reward',
          expires_at: new Date(Date.now() + 28 * 86400000).toISOString(), created_at: now,
        });
        tx.update(questRef, { claimed: true, claimed_at: now, updated_at: now });
      }
      tx.update(claimRef, {
        status: approve ? 'approved' : 'rejected', reviewed_by: c.email,
        reviewed_at: serverTimestamp(), updated_at: serverTimestamp(),
        ...(approve ? { verified_join_count: progress!.joinCount, verified_win_count: progress!.winCount, verified_kill_count: progress!.killCount } : {}),
      });
      return { ok: true, coinsAwarded: approve ? 100 : 0 };
    });
  },

  // ---------------- admin wallet + gateways ----------------
  loadAllWalletRequests: async (p, c) => {
    adminOnly(c);
    const [tx, players] = await Promise.all([rows('wallet_transactions', orderBy('created_at', 'desc'), limit(500)), rows('player_profiles')]);
    const by = new Map(players.map(x => [x.id, x]));
    return tx.filter(t => ['deposit', 'withdrawal'].includes(t.type) && (!p.status || t.status === p.status))
      .map(t => ({ ...t, username: by.get(t.player_id)?.username, user_email: by.get(t.player_id)?.user_email, matches_since_deposit: 0 }));
  },
  reviewWalletRequest: async (p, c) => {
    adminOnly(c);
    const id = String(p.id ?? '');
    if (!id) throw new Error('Withdrawal request not found.');
    const requestRef = doc(db, 'wallet_transactions', id);
    return runTransaction(db, async tx => {
      const requestSnap = await tx.get(requestRef);
      const requestData = requestSnap.data();
      if (!requestSnap.exists() || requestData?.type !== 'withdrawal' || requestData.status !== 'pending') {
        throw new Error('This withdrawal request is no longer pending.');
      }
      const approve = p.status === 'approved';
      const now = new Date().toISOString();
      if (!approve) {
        const walletRef = doc(db, 'wallets', String(requestData.player_id));
        const walletSnap = await tx.get(walletRef);
        if (!walletSnap.exists()) throw new Error('Player wallet not found.');
        tx.update(walletRef, {
          winnings: Math.round((Number(walletSnap.data().winnings || 0) + Number(requestData.amount || 0)) * 100) / 100,
          updated_at: now,
        });
      }
      tx.update(requestRef, {
        status: approve ? 'approved' : 'rejected',
        reviewed_by: c.email,
        redeem_code: p.redeemCode ? String(p.redeemCode).slice(0, 120) : requestData.redeem_code || null,
        updated_at: now,
      });
      return { ok: true };
    });
  },
  loadAllPaymentGatewaySettings: async (p, c) => { adminOnly(c); return (await rows('payment_gateway_settings')).sort((a, b) => a.sort_order - b.sort_order).map(g => ({ ...g, api_key: '', api_key_present: !!g.api_key })); },
  createPaymentGatewaySetting: async (p, c) => {
    adminOnly(c);
    await demote(p);
    await put('payment_gateway_settings', gw(p, c, { is_active: false, usage_count: 0, created_by: c.email }));
  },
  updatePaymentGatewaySetting: async (p, c) => { adminOnly(c); await demote(p); await patch('payment_gateway_settings', p.id, gw(p, c, {})); },
  setPaymentGatewaySettingActive: async (p, c) => {
    adminOnly(c); await patch('payment_gateway_settings', p.id, { is_active: !!p.isActive, ...(p.isActive ? {} : { is_primary: false }) });
  },
  loadPaymentGatewayRotationSetting: singleton('gateway_rotation', { rotate_usage: false }),
  updatePaymentGatewayRotationSetting: async (p, c) => {
    adminOnly(c);
    await put('settings', { id: 'gateway_rotation', rotate_usage: !!p.rotateUsage, updated_by: c.email });
  },
  loadPayoutGatewayRotationSetting: singleton('payout_gateway_rotation', { rotate_usage: false }),
  updatePayoutGatewayRotationSetting: async (p, c) => {
    adminOnly(c);
    await put('settings', { id: 'payout_gateway_rotation', rotate_usage: !!p.rotateUsage, updated_by: c.email });
  },
  setPaymentGatewaySettingPrimary: async (p, c) => {
    adminOnly(c);
    const all = await rows('payment_gateway_settings');
    const id = String(p.id);
    const target = all.find(g => String(g.id) === id);
    if (!target?.is_active || !target.supports_deposits) throw new Error('Choose an active gateway that supports deposits.');
    const refs = all.map(g => doc(db, 'payment_gateway_settings', String(g.id)));
    await runTransaction(db, async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const selected = snapshots.find(s => s.id === id);
      if (!selected?.exists() || selected.data().is_active !== true || selected.data().supports_deposits !== true) {
        throw new Error('The selected deposit gateway is no longer active.');
      }
      snapshots.forEach((snapshot, index) => {
        if (snapshot.exists()) tx.update(refs[index], { is_primary: snapshot.id === id, updated_at: new Date().toISOString() });
      });
    });
  },
  setPaymentGatewaySettingPrimaryPayout: async (p, c) => {
    adminOnly(c);
    const all = await rows('payment_gateway_settings');
    const id = String(p.id);
    const target = all.find(g => String(g.id) === id);
    if (!target?.is_active || !target.supports_payouts) throw new Error('Choose an active gateway that supports payouts.');
    const refs = all.map(g => doc(db, 'payment_gateway_settings', String(g.id)));
    await runTransaction(db, async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const selected = snapshots.find(s => s.id === id);
      if (!selected?.exists() || selected.data().is_active !== true || selected.data().supports_payouts !== true) {
        throw new Error('The selected payout gateway is no longer active.');
      }
      snapshots.forEach((snapshot, index) => {
        if (snapshot.exists()) tx.update(refs[index], { is_primary_payout: snapshot.id === id, updated_at: new Date().toISOString() });
      });
    });
  },
  deletePaymentGatewaySetting: async (p, c) => {
    adminOnly(c);
    const all = await rows('payment_gateway_settings');
    const id = String(p.id);
    const target = all.find(g => String(g.id) === id);
    if (!target) throw new Error('Payment gateway not found.');
    const nextDeposit = target.is_primary
      ? all.find(g => String(g.id) !== id && g.is_active && g.supports_deposits)
      : null;
    const nextPayout = target.is_primary_payout
      ? all.find(g => String(g.id) !== id && g.is_active && g.supports_payouts)
      : null;
    if (target.is_primary && !nextDeposit) throw new Error('Set another active deposit gateway as Primary before removing this one.');
    if (target.is_primary_payout && !nextPayout) throw new Error('Set another active payout gateway as Primary before removing this one.');
    const refs = all.map(g => doc(db, 'payment_gateway_settings', String(g.id)));
    await runTransaction(db, async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const selectedIndex = snapshots.findIndex(s => s.id === id && s.exists());
      if (selectedIndex < 0) throw new Error('Payment gateway not found.');
      const selected = snapshots[selectedIndex].data();
      if (selected.is_primary && !nextDeposit) throw new Error('Choose another active deposit gateway first.');
      if (selected.is_primary_payout && !nextPayout) throw new Error('Choose another active payout gateway first.');
      if (nextDeposit) tx.update(doc(db, 'payment_gateway_settings', String(nextDeposit.id)), { is_primary: true, updated_at: new Date().toISOString() });
      if (nextPayout) tx.update(doc(db, 'payment_gateway_settings', String(nextPayout.id)), { is_primary_payout: true, updated_at: new Date().toISOString() });
      tx.delete(refs[selectedIndex]);
    });
  },

  // ---------------- manual UPI collection settings ----------------
  loadAllUpiSettings: async (p, c) => {
    adminOnly(c);
    return (await rows('upi_payment_settings')).sort((a, b) => (+a.sort_order || 0) - (+b.sort_order || 0) || (+a.id - +b.id));
  },
  createUpiSetting: async (p, c) => {
    adminOnly(c);
    const upiId = String(p.upiId || '').trim();
    if (!upiId || upiId.length > 120) throw new Error('Enter a valid UPI ID.');
    const id = newId();
    await put('upi_payment_settings', {
      id, upi_id: upiId, qr_image_url: p.qrImageUrl ? String(p.qrImageUrl).slice(0, 2048) : null,
      label: p.label ? String(p.label).trim().slice(0, 80) : null,
      sort_order: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : 0,
      is_active: true, is_primary: false, usage_count: 0, created_by: c.email, updated_by: c.email,
    });
    return { id };
  },
  updateUpiSetting: async (p, c) => {
    adminOnly(c);
    const upiId = String(p.upiId || '').trim();
    if (!p.id || !upiId || upiId.length > 120) throw new Error('Enter a valid UPI ID.');
    await patch('upi_payment_settings', p.id, {
      upi_id: upiId, qr_image_url: p.qrImageUrl ? String(p.qrImageUrl).slice(0, 2048) : null,
      label: p.label ? String(p.label).trim().slice(0, 80) : null,
      sort_order: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : 0, updated_by: c.email,
    });
  },
  setUpiSettingActive: async (p, c) => {
    adminOnly(c);
    const target = await one('upi_payment_settings', p.id);
    if (!target) throw new Error('UPI setting not found.');
    if (!p.isActive && target.is_primary) throw new Error('Choose another Primary UPI ID before deactivating this one.');
    if (!p.isActive) {
      const active = await rows('upi_payment_settings', where('is_active', '==', true));
      if (active.length <= 1) throw new Error('At least one UPI ID must remain active.');
    }
    await patch('upi_payment_settings', p.id, { is_active: !!p.isActive, updated_by: c.email });
  },
  setUpiSettingPrimary: async (p, c) => {
    adminOnly(c);
    const all = await rows('upi_payment_settings');
    const id = String(p.id);
    if (!all.some(s => String(s.id) === id)) throw new Error('UPI setting not found.');
    const refs = all.map(s => doc(db, 'upi_payment_settings', String(s.id)));
    await runTransaction(db, async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      const selected = snapshots.find(s => s.id === id);
      if (!selected?.exists() || selected.data().is_active !== true) throw new Error('Only an active UPI ID can be Primary.');
      snapshots.forEach((snapshot, index) => {
        if (snapshot.exists()) tx.update(refs[index], {
          is_primary: snapshot.id === id, updated_by: c.email, updated_at: new Date().toISOString(),
        });
      });
    });
  },
  reorderUpiSetting: async (p, c) => {
    adminOnly(c);
    await patch('upi_payment_settings', p.id, {
      sort_order: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : 0, updated_by: c.email,
    });
  },
  loadUpiRotationSetting: async (p, c) => {
    adminOnly(c);
    const settings = await rows('upi_rotation_settings', orderBy('id', 'asc'), limit(1));
    if (settings.length) return settings;
    const id = 1;
    await put('upi_rotation_settings', { id, rotate_usage: false, updated_by: c.email });
    return [{ id, rotate_usage: false, updated_by: c.email }];
  },
  updateUpiRotationSetting: async (p, c) => {
    adminOnly(c);
    const currentSetting = await one('upi_rotation_settings', p.id);
    if (!currentSetting) throw new Error('UPI rotation setting not found. Refresh the page and try again.');
    await patch('upi_rotation_settings', p.id, { rotate_usage: !!p.rotateUsage, updated_by: c.email });
  },
  loadPendingDeposits: async (p, c) => {
    adminOnly(c);
    const [transactions, players] = await Promise.all([
      rows('wallet_transactions', where('type', '==', 'deposit'), limit(500)),
      rows('player_profiles'),
    ]);
    const byId = new Map(players.map(player => [String(player.id), player]));
    return transactions
      .filter(t => t.deposit_method === 'manual_upi' && (!p.status || t.status === p.status))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, 300)
      .map(t => ({
        ...t, username: byId.get(String(t.player_id))?.username,
        user_email: byId.get(String(t.player_id))?.user_email,
      }));
  },

  // ---------------- Arena Pass perks and partner deals ----------------
  createArenaPassPerk: async (p, c) => {
    adminOnly(c);
    const planId = Number(p.planId), title = String(p.title || '').trim().slice(0,120);
    if (!planId || !title || !(await one('arena_pass_plans', planId))) throw new Error('Choose a valid Arena Pass tier and enter a title.');
    const id = newId();
    await put('arena_pass_perks', { id, plan_id: planId, icon_key: String(p.iconKey || 'sparkles').slice(0,60),
      title, description: String(p.description || '').slice(0,500), sort_order: Number(p.sortOrder) || 0, is_active: true });
    return { id };
  },
  updateArenaPassPerk: async (p, c) => {
    adminOnly(c);
    const old = await one('arena_pass_perks', p.id);
    if (!old) throw new Error('Arena Pass perk not found.');
    const title = String(p.title || '').trim().slice(0,120);
    if (!title) throw new Error('Perk title is required.');
    await patch('arena_pass_perks', p.id, { icon_key: String(p.iconKey || 'sparkles').slice(0,60), title,
      description: String(p.description || '').slice(0,500), is_active: !!p.isActive, sort_order: Number(p.sortOrder) || 0 });
    return { ok: true };
  },
  deleteArenaPassPerk: async (p, c) => {
    adminOnly(c);
    const old = await one('arena_pass_perks', p.id);
    if (!old) throw new Error('Arena Pass perk not found.');
    await remove('arena_pass_perks', p.id);
    return { ok: true };
  },
  createArenaPassPartnerDeal: async (p, c) => {
    adminOnly(c);
    const title = String(p.title || '').trim().slice(0,140);
    const planIds: number[] = Array.from(new Set<number>((Array.isArray(p.eligiblePlanIds) ? p.eligiblePlanIds : []).map((id: any) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0)));
    if (!title || !planIds.length) throw new Error('Enter a deal title and choose at least one eligible tier.');
    const plans = await Promise.all(planIds.map(id => one('arena_pass_plans', id)));
    if (plans.some(plan => !plan)) throw new Error('One or more selected Arena Pass tiers do not exist.');
    const id = newId();
    await put('arena_pass_partner_deals', { id, title, description: String(p.description || '').slice(0,1000),
      category: String(p.category || '').slice(0,80), logo_url: p.logoUrl || null, cta_label: p.ctaLabel || null,
      cta_url: p.ctaUrl || null, sort_order: Number(p.sortOrder) || 0, is_active: true });
    await Promise.all(planIds.map(planId => put('arena_pass_partner_deal_tiers', {
      id: `${id}_${planId}`, deal_id: id, plan_id: planId,
    })));
    return { id };
  },
  updateArenaPassPartnerDeal: async (p, c) => {
    adminOnly(c);
    const old = await one('arena_pass_partner_deals', p.id);
    if (!old) throw new Error('Arena Pass partner deal not found.');
    const title = String(p.title || '').trim().slice(0,140);
    const planIds: number[] = Array.from(new Set<number>((Array.isArray(p.eligiblePlanIds) ? p.eligiblePlanIds : []).map((id: any) => Number(id)).filter((id: number) => Number.isInteger(id) && id > 0)));
    if (!title || !planIds.length) throw new Error('Enter a deal title and choose at least one eligible tier.');
    const plans = await Promise.all(planIds.map(id => one('arena_pass_plans', id)));
    if (plans.some(plan => !plan)) throw new Error('One or more selected Arena Pass tiers do not exist.');
    await patch('arena_pass_partner_deals', p.id, { title, description: String(p.description || '').slice(0,1000),
      category: String(p.category || '').slice(0,80), logo_url: p.logoUrl || null, cta_label: p.ctaLabel || null,
      cta_url: p.ctaUrl || null, is_active: !!p.isActive, sort_order: Number(p.sortOrder) || 0 });
    const previous = await rows('arena_pass_partner_deal_tiers', where('deal_id', '==', Number(p.id)));
    await Promise.all(previous.map(item => remove('arena_pass_partner_deal_tiers', item.id)));
    await Promise.all(planIds.map(planId => put('arena_pass_partner_deal_tiers', {
      id: `${p.id}_${planId}`, deal_id: Number(p.id), plan_id: planId,
    })));
    return { ok: true };
  },
  deleteArenaPassPartnerDeal: async (p, c) => {
    adminOnly(c);
    const old = await one('arena_pass_partner_deals', p.id);
    if (!old) throw new Error('Arena Pass partner deal not found.');
    const links = await rows('arena_pass_partner_deal_tiers', where('deal_id', '==', Number(p.id)));
    await Promise.all(links.map(item => remove('arena_pass_partner_deal_tiers', item.id)));
    await remove('arena_pass_partner_deals', p.id);
    return { ok: true };
  },

  // ---------------- coupon catalogue (not purchase or wallet-credit actions) ----------------
  loadCouponBrands: async () => (await rows('coupon_brands'))
    .sort((a,b) => Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id) - Number(b.id)),
  createCouponBrand: async (p, c) => {
    adminOnly(c);
    const name = String(p.name || '').trim().slice(0,100);
    const discount = Number(p.discountPercent), coins = Number(p.coinsPerTenRupees);
    const min = Number(p.minAmount), max = Number(p.maxAmount);
    if (!name || !Number.isFinite(discount) || discount < 0 || discount > 100 || !Number.isFinite(coins) || coins < 0
      || !Number.isFinite(min) || min < 0 || !Number.isFinite(max) || max < min) throw new Error('Check the coupon brand details and amount limits.');
    const id = newId();
    await put('coupon_brands', { id, name, logo_url: p.logoUrl || null, discount_percent: discount,
      coins_per_ten_rupees: Math.floor(coins), min_amount: min, max_amount: max,
      sort_order: Number(p.sortOrder) || 0, is_active: true, in_stock: true });
    return { id };
  },
  updateCouponBrand: async (p, c) => {
    adminOnly(c);
    const old = await one('coupon_brands', p.id);
    if (!old) throw new Error('Coupon brand not found.');
    const name = String(p.name || '').trim().slice(0,100);
    const discount = Number(p.discountPercent), coins = Number(p.coinsPerTenRupees);
    const min = Number(p.minAmount), max = Number(p.maxAmount);
    if (!name || !Number.isFinite(discount) || discount < 0 || discount > 100 || !Number.isFinite(coins) || coins < 0
      || !Number.isFinite(min) || min < 0 || !Number.isFinite(max) || max < min) throw new Error('Check the coupon brand details and amount limits.');
    await patch('coupon_brands', p.id, { name, logo_url: p.logoUrl || null, discount_percent: discount,
      coins_per_ten_rupees: Math.floor(coins), min_amount: min, max_amount: max, sort_order: Number(p.sortOrder) || 0 });
    return { ok: true };
  },
  setCouponBrandActive: async (p, c) => {
    adminOnly(c); if (!(await one('coupon_brands', p.id))) throw new Error('Coupon brand not found.');
    await patch('coupon_brands', p.id, { is_active: !!p.isActive }); return { ok: true };
  },
  setCouponBrandStock: async (p, c) => {
    adminOnly(c); if (!(await one('coupon_brands', p.id))) throw new Error('Coupon brand not found.');
    await patch('coupon_brands', p.id, { in_stock: !!p.inStock }); return { ok: true };
  },
  deleteCouponBrand: async (p, c) => {
    adminOnly(c);
    const old = await one('coupon_brands', p.id);
    if (!old) throw new Error('Coupon brand not found.');
    const orders = await rows('coupon_orders', limit(5000));
    if (orders.some(order => String(order.brand_id ?? order.coupon_brand_id) === String(p.id))) {
      throw new Error('This brand has existing coupon orders and cannot be deleted.');
    }
    await remove('coupon_brands', p.id); return { ok: true };
  },

  // ---------------- partner benefits and ordering ----------------
  insertPartnerBenefit: async (p, c) => {
    adminOnly(c);
    const title = String(p.title || '').trim().slice(0,120);
    if (!title) throw new Error('Benefit title is required.');
    const id = newId();
    await put('partner_benefits', { id, icon: String(p.icon || 'star').slice(0,60), title,
      description: String(p.description || '').slice(0,500), sort_order: Number(p.sortOrder) || 0, is_active: p.isActive !== false });
    return { id };
  },
  updatePartnerBenefit: async (p, c) => {
    adminOnly(c);
    const old = await one('partner_benefits', p.id);
    if (!old) throw new Error('Partner benefit not found.');
    const title = String(p.title || '').trim().slice(0,120);
    if (!title) throw new Error('Benefit title is required.');
    await patch('partner_benefits', p.id, { icon: String(p.icon || 'star').slice(0,60), title,
      description: String(p.description || '').slice(0,500), sort_order: Number(p.sortOrder) || 0, is_active: !!p.isActive });
    return { ok: true };
  },
  deletePartnerBenefit: async (p, c) => {
    adminOnly(c); if (!(await one('partner_benefits', p.id))) throw new Error('Partner benefit not found.');
    await remove('partner_benefits', p.id); return { ok: true };
  },
  reorderPartner: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), old = await one('partners', id);
    if (!old) throw new Error('Partner not found.');
    await patch('partners', id, { sort_order: Number(p.sortOrder) || 0 });
    return { ok: true };
  },

  // ---------------- tournament bracket and match score management ----------------
  createMatch: async (p, c) => {
    adminOnly(c);
    const tournamentId = Number(p.tournamentId), roundNumber = Number(p.roundNumber), matchNumber = Number(p.matchNumber);
    const playerAId = Number(p.playerAId), playerBId = p.playerBId == null || p.playerBId === '' ? null : Number(p.playerBId);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0 || !Number.isInteger(roundNumber) || roundNumber <= 0
      || !Number.isInteger(matchNumber) || matchNumber <= 0 || !Number.isInteger(playerAId) || playerAId <= 0
      || (playerBId !== null && (!Number.isInteger(playerBId) || playerBId <= 0 || playerBId === playerAId))) {
      throw new Error('Enter a valid tournament, round, match number, and distinct registered players.');
    }
    const [tournament, registrations] = await Promise.all([
      (async () => (await one('tournaments', tournamentId)) ?? (await one('public_tournaments', tournamentId)))(),
      rows('registrations', where('tournament_id', '==', tournamentId)),
    ]);
    if (!tournament) throw new Error('Tournament not found.');
    const registered = new Set(registrations.map(r => Number(r.player_id)));
    if (!registered.has(playerAId) || (playerBId !== null && !registered.has(playerBId))) {
      throw new Error('Both players must be registered for this tournament.');
    }
    const id = newId();
    await put('matches', { id, tournament_id: tournamentId, round_number: roundNumber, match_number: matchNumber,
      player_a_id: playerAId, player_b_id: playerBId, scheduled_at: p.scheduledAt || null, status: 'pending',
      player_a_score: null, player_b_score: null, winner_id: null });
    return { id };
  },
  updateMatchResult: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid match.');
    const score = (value: any) => {
      if (value === null || value === undefined || value === '') return null;
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0) throw new Error('Scores must be non-negative whole numbers.');
      return n;
    };
    const playerAScore = score(p.playerAScore), playerBScore = score(p.playerBScore);
    const status = String(p.status || 'completed');
    if (!['pending','live','completed'].includes(status)) throw new Error('Invalid match status.');
    const matchRef = doc(db, 'matches', String(id));
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(matchRef);
      if (!snapshot.exists()) throw new Error('Match not found.');
      const match = snapshot.data();
      const winnerId = status !== 'completed' ? null
        : Number(match.player_b_id) > 0
          ? (playerAScore !== null && playerBScore !== null && playerAScore !== playerBScore
            ? (playerAScore > playerBScore ? Number(match.player_a_id) : Number(match.player_b_id)) : null)
          : (playerAScore !== null ? Number(match.player_a_id) : null);
      if (winnerId !== null && ![Number(match.player_a_id), Number(match.player_b_id)].includes(winnerId)) {
        throw new Error('Winner must be one of the players in this match.');
      }
      await updateMatchStatsInTransaction(tx, match, status, winnerId);
      tx.update(matchRef, { player_a_score: playerAScore, player_b_score: playerBScore, winner_id: winnerId,
        status, updated_at: new Date().toISOString() });
    });
    return { ok: true };
  },
  deleteMatch: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    const match = await one('matches', id);
    if (!match) throw new Error('Match not found.');
    const linkedTransactions = await rows('wallet_transactions', where('match_id', '==', id), limit(100));
    const prizes = linkedTransactions.filter(item => item.type === 'prize');
    if (prizes.length) throw new Error('This match has prize transactions. Keep the match record to preserve the wallet audit trail.');
    const matchRef = doc(db, 'matches', String(id));
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(matchRef);
      if (!snapshot.exists()) return;
      await updateMatchStatsInTransaction(tx, snapshot.data(), 'deleted', null);
      tx.delete(matchRef);
    });
    const results = await rows('match_results', where('match_id', '==', id));
    await Promise.all(results.map(result => remove('match_results', result.id)));
    return { ok: true };
  },

  // ---------------- store orders (owner-scoped reads; admin fulfilment only) ----------------
  loadMyStoreOrders: async (_p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const orders = await rows('store_orders', where('player_id', '==', Number(profile.id)));
    const sorted = orders.sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const itemsByOrder = await Promise.all(sorted.map(order =>
      rows('store_order_items', where('order_id', '==', Number(order.id)))
    ));
    return sorted.map((order,index) => ({ ...order, items: storeItemsForOrder(itemsByOrder[index], Number(order.id)) }));
  },
  loadAllStoreOrders: async (_p, c) => {
    adminOnly(c);
    const [orders, players, items] = await Promise.all([
      rows('store_orders', orderBy('created_at','desc'), limit(300)),
      rows('player_profiles'),
      rows('store_order_items', limit(5000)),
    ]);
    const playerById = new Map(players.map(player => [String(player.id), player]));
    return orders.map(order => ({
      ...order, username: playerById.get(String(order.player_id))?.username ?? null,
      user_email: playerById.get(String(order.player_id))?.user_email ?? null,
      items: storeItemsForOrder(items, Number(order.id)),
    }));
  },
  loadStoreOrderById: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return [];
    const order = await one('store_orders', id);
    if (!order) return [];
    const [player, items] = await Promise.all([
      one('player_profiles', Number(order.player_id)),
      rows('store_order_items', where('order_id', '==', id)),
    ]);
    return [{ ...order, username: player?.username ?? null, user_email: player?.user_email ?? null,
      items: storeItemsForOrder(items, id) }];
  },
  updateStoreOrderStatus: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), status = String(p.status || '');
    if (!Number.isInteger(id) || id <= 0 || !['shipped','delivered','cancelled'].includes(status)) {
      throw new Error('Choose a valid order status.');
    }
    const tracking = p.trackingNumber == null ? null : String(p.trackingNumber).trim().slice(0,100);
    const orderRef = doc(db, 'store_orders', String(id));
    const notificationId = newId();
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(orderRef);
      if (!snapshot.exists()) throw new Error('Store order not found.');
      const order = snapshot.data();
      const valid = (order.status === 'processing' && ['shipped','cancelled'].includes(status))
        || (order.status === 'shipped' && ['delivered','cancelled'].includes(status));
      if (!valid) throw new Error('This store order can no longer be moved to that status.');
      const trackingNumber = status === 'cancelled' ? null : (tracking || order.tracking_number || null);
      tx.update(orderRef, { status, tracking_number: trackingNumber, updated_at: new Date().toISOString() });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: Number(order.player_id),
        title: status === 'cancelled' ? 'Store order cancelled' : 'Store order update',
        message: status === 'shipped'
          ? `Your Arena League order #${id} has been shipped.${trackingNumber ? ` Tracking: ${trackingNumber}` : ''}`
          : status === 'delivered' ? `Your Arena League order #${id} has been marked as delivered.`
          : `Your Arena League order #${id} has been cancelled. Contact support if you need help.`,
        type: status === 'cancelled' ? 'warning' : 'info', is_read: false, created_at: new Date().toISOString(),
      });
    });
    return { ok: true };
  },

  // ---------------- coupon order history and manual fulfilment ----------------
  loadMyCouponOrders: async (_p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const orders = (await rows('coupon_orders', where('player_id','==',Number(profile.id))))
      .sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const brands = await rows('coupon_brands');
    const brandById = new Map(brands.map(brand => [String(brand.id), brand]));
    return orders.map(order => ({
      ...order, brand_name: brandById.get(String(order.brand_id))?.name ?? 'Coupon',
      brand_logo_url: brandById.get(String(order.brand_id))?.logo_url ?? null,
    }));
  },
  loadAllCouponOrders: async (_p, c) => {
    adminOnly(c);
    const [orders, brands, players] = await Promise.all([
      rows('coupon_orders', orderBy('created_at','desc'), limit(300)),
      rows('coupon_brands'), rows('player_profiles'),
    ]);
    const brandById = new Map(brands.map(brand => [String(brand.id), brand]));
    const playerById = new Map(players.map(player => [String(player.id), player]));
    return orders.map(order => ({
      ...order, brand_name: brandById.get(String(order.brand_id))?.name ?? 'Coupon',
      brand_logo_url: brandById.get(String(order.brand_id))?.logo_url ?? null,
      username: playerById.get(String(order.player_id))?.username ?? null,
      user_email: playerById.get(String(order.player_id))?.user_email ?? null,
    }));
  },
  fulfillCouponOrder: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id), redeemCode = String(p.redeemCode || '').trim().slice(0,200);
    if (!Number.isInteger(id) || id <= 0 || redeemCode.length < 2) throw new Error('Enter a valid coupon redeem code.');
    const orderRef = doc(db, 'coupon_orders', String(id));
    const notificationId = newId();
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(orderRef);
      if (!snapshot.exists()) throw new Error('Coupon order not found.');
      const order = snapshot.data();
      if (order.status !== 'processing') throw new Error('Only processing coupon orders can be fulfilled.');
      const nowAt = new Date().toISOString();
      tx.update(orderRef, { status: 'delivered', redeem_code: redeemCode, fulfilled_by: c.email,
        fulfilled_at: nowAt, updated_at: nowAt });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: Number(order.player_id), title: 'Your coupon is ready',
        message: 'Your coupon order has been fulfilled. Open My Coupons to view the redeem code.',
        type: 'success', is_read: false, created_at: nowAt,
      });
    });
    return { ok: true };
  },
  markCouponOrderFailed: async (p, c) => {
    adminOnly(c);
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid coupon order.');
    const orderRef = doc(db, 'coupon_orders', String(id));
    const notificationId = newId();
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(orderRef);
      if (!snapshot.exists()) throw new Error('Coupon order not found.');
      const order = snapshot.data();
      if (order.status !== 'processing') throw new Error('Only processing coupon orders can be marked failed.');
      const nowAt = new Date().toISOString();
      tx.update(orderRef, { status: 'failed', updated_at: nowAt });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: Number(order.player_id), title: 'Coupon order update',
        message: 'Your coupon order could not be fulfilled. Contact Arena League support for assistance.',
        type: 'warning', is_read: false, created_at: nowAt,
      });
    });
    return { ok: true };
  },

  // ---------------- Partner Program applications and moderation ----------------
  loadAllPartnerProgramTerms: async (_p,c) => {
    adminOnly(c);
    return (await rows('partner_program_terms')).sort((a,b) => Number(b.version || 0) - Number(a.version || 0));
  },
  loadMyPartnerProgramApplication: async (_p,c) => {
    const profile = await me(c);
    if (!profile) return [];
    const applications = await rows('partner_program_applications', where('player_id','==',Number(profile.id)));
    return applications.sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0,1);
  },
  loadPartnerProgramApplications: async (p,c) => {
    adminOnly(c);
    const [applications, players] = await Promise.all([rows('partner_program_applications'), rows('player_profiles')]);
    const playerById = new Map(players.map(player => [String(player.id), player]));
    const status = p.status && p.status !== 'all' ? String(p.status) : '';
    const search = String(p.search || '').trim().toLowerCase();
    const filtered = applications.filter(application => {
      const player = playerById.get(String(application.player_id));
      return (!status || application.status === status)
        && (!search || String(player?.username || '').toLowerCase().includes(search));
    }).sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const offset = Math.max(0, Number(p.offset) || 0), take = Math.max(1, Math.min(300, Number(p.limit) || 100));
    return filtered.slice(offset, offset + take).map(application => ({
      ...application, username: playerById.get(String(application.player_id))?.username ?? null,
      user_email: playerById.get(String(application.player_id))?.user_email ?? null,
      total_count: filtered.length,
    }));
  },
  loadActivePartnerProgramMembers: async (p,c) => {
    adminOnly(c);
    const [players] = await Promise.all([rows('player_profiles')]);
    const status = p.status && p.status !== 'all' ? String(p.status) : '';
    const search = String(p.search || '').trim().toLowerCase();
    const filtered = players.filter(player => ['active','suspended'].includes(String(player.partner_status || ''))
      && (!status || player.partner_status === status)
      && (!search || String(player.username || '').toLowerCase().includes(search)))
      .sort((a,b) => String(a.username || '').localeCompare(String(b.username || '')));
    const offset = Math.max(0, Number(p.offset) || 0), take = Math.max(1, Math.min(300, Number(p.limit) || 100));
    return filtered.slice(offset, offset + take).map(player => ({
      player_id: player.id, username: player.username, user_email: player.user_email,
      avatar_url: player.avatar_url ?? null, partner_status: player.partner_status, total_count: filtered.length,
    }));
  },
  loadPartnerStatusEvents: async (p,c) => {
    adminOnly(c);
    const events = await rows('partner_program_status_events', where('player_id','==',Number(p.playerId)));
    return events.sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  },
  publishPartnerProgramTerms: async (p,c) => {
    adminOnly(c);
    const content = String(p.content || '').trim().slice(0,20000);
    if (!content) throw new Error('Terms content cannot be empty.');
    const previous = await rows('partner_program_terms');
    const version = Math.max(0, ...previous.map(item => Number(item.version) || 0)) + 1;
    await Promise.all(previous.filter(item => item.is_active).map(item =>
      patch('partner_program_terms', item.id, { is_active: false })
    ));
    const id = newId(), nowAt = new Date().toISOString();
    await put('partner_program_terms', { id, version, content, is_active: true, created_by: c.email, created_at: nowAt });
    return { id, version };
  },
  submitPartnerProgramApplication: async (p,c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Create your player profile before applying.');
    if (p.termsAccepted !== true) throw new Error('Accept the current Partner Program terms to continue.');
    const channelName = String(p.channelName || '').trim().slice(0,120);
    const pitch = String(p.pitch || '').trim().slice(0,3000);
    if (!channelName || !pitch) throw new Error('Channel name and application pitch are required.');
    const activeTerms = (await rows('partner_program_terms', where('is_active','==',true), limit(1)))[0];
    if (!activeTerms) throw new Error('Partner Program terms have not been published yet.');
    const applications = await rows('partner_program_applications', where('player_id','==',Number(profile.id)));
    if (applications.some(application => ['pending','approved'].includes(String(application.status)))) {
      throw new Error('You already have a pending or approved Partner Program application.');
    }
    const id = newId(), nowAt = new Date().toISOString();
    await put('partner_program_applications', {
      id, player_id: Number(profile.id), channel_name: channelName,
      platform_links: String(p.platformLinks || '').trim().slice(0,2000) || null,
      audience_size: String(p.audienceSize || '').trim().slice(0,80) || null,
      pitch, status: 'pending', terms_version_accepted: Number(activeTerms.version),
      terms_accepted_at: nowAt, reviewed_by: null, review_note: null, reviewed_at: null,
      created_at: nowAt, updated_at: nowAt,
    });
    return { id, status: 'pending' };
  },
  reviewPartnerProgramApplication: async (p,c) => {
    adminOnly(c);
    const id = Number(p.id), status = String(p.status || '');
    if (!Number.isInteger(id) || id <= 0 || !['approved','rejected'].includes(status)) throw new Error('Choose a valid application decision.');
    const applicationRef = doc(db, 'partner_program_applications', String(id));
    const notificationId = newId(), nowAt = new Date().toISOString();
    await runTransaction(db, async tx => {
      const applicationSnapshot = await tx.get(applicationRef);
      if (!applicationSnapshot.exists()) throw new Error('Partner Program application not found.');
      const application = applicationSnapshot.data();
      if (application.status !== 'pending') throw new Error('This application has already been reviewed.');
      const playerRef = doc(db, 'player_profiles', String(application.player_id));
      const playerSnapshot = await tx.get(playerRef);
      if (!playerSnapshot.exists()) throw new Error('Applicant profile not found.');
      tx.update(applicationRef, { status, review_note: String(p.reviewNote || '').trim().slice(0,1000) || null,
        reviewed_by: c.email, reviewed_at: nowAt, updated_at: nowAt });
      tx.update(playerRef, { is_program_partner: status === 'approved',
        partner_status: status === 'approved' ? 'active' : 'none', updated_at: nowAt });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: Number(application.player_id),
        title: status === 'approved' ? 'Partner Program application approved' : 'Partner Program application update',
        message: status === 'approved'
          ? 'Congratulations! Your Partner Program application was approved. Partner video uploads are now available.'
          : 'Your Partner Program application was not approved. You can review feedback and re-apply.',
        type: status === 'approved' ? 'success' : 'info', is_read: false, created_at: nowAt,
      });
    });
    return { ok: true };
  },
  suspendPartner: async (p,c) => {
    adminOnly(c);
    const playerId = Number(p.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) throw new Error('Invalid player.');
    const playerRef = doc(db, 'player_profiles', String(playerId));
    const eventId = newId(), notificationId = newId(), nowAt = new Date().toISOString();
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(playerRef);
      if (!snapshot.exists() || snapshot.data().partner_status !== 'active') throw new Error('Only active partners can be suspended.');
      tx.update(playerRef, { partner_status: 'suspended', is_program_partner: false, updated_at: nowAt });
      tx.set(doc(db, 'partner_program_status_events', String(eventId)), {
        id: eventId, player_id: playerId, action: 'suspended', reason: String(p.reason || '').trim().slice(0,1000) || null,
        performed_by: c.email, created_at: nowAt,
      });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: playerId, title: 'Partner Program access suspended',
        message: String(p.reason || '').trim()
          ? `Your Partner Program access was suspended. Reason: ${String(p.reason).trim().slice(0,500)}`
          : 'Your Partner Program access was suspended by an administrator.',
        type: 'warning', is_read: false, created_at: nowAt,
      });
    });
    return { ok: true };
  },
  reactivatePartner: async (p,c) => {
    adminOnly(c);
    const playerId = Number(p.playerId);
    if (!Number.isInteger(playerId) || playerId <= 0) throw new Error('Invalid player.');
    const playerRef = doc(db, 'player_profiles', String(playerId));
    const eventId = newId(), notificationId = newId(), nowAt = new Date().toISOString();
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(playerRef);
      if (!snapshot.exists() || snapshot.data().partner_status !== 'suspended') throw new Error('Only suspended partners can be reactivated.');
      tx.update(playerRef, { partner_status: 'active', is_program_partner: true, updated_at: nowAt });
      tx.set(doc(db, 'partner_program_status_events', String(eventId)), {
        id: eventId, player_id: playerId, action: 'reactivated', reason: String(p.reason || '').trim().slice(0,1000) || null,
        performed_by: c.email, created_at: nowAt,
      });
      tx.set(doc(db, 'notifications', String(notificationId)), {
        id: notificationId, player_id: playerId, title: 'Partner Program access restored',
        message: 'Your Partner Program access has been restored. You can upload videos again.',
        type: 'success', is_read: false, created_at: nowAt,
      });
    });
    return { ok: true };
  },

  // ---------------- partner video hub and creator feed reads ----------------
  loadCreatorFeedPosts: async (_p,c) => {
    const [posts,polls,options,profile] = await Promise.all([
      rows('creator_feed_posts'), rows('polls'), rows('poll_options'), me(c),
    ]);
    const ownVotes = profile
      ? await rows('poll_votes', where('player_id','==',Number(profile.id)))
      : [];
    const playerIds = [...new Set(posts.map(post => String(post.player_id)))];
    const players = await rows('player_profiles');
    const playerById = new Map(players.map(player => [String(player.id),player]));
    const pollById = new Map(polls.map(poll => [String(poll.id),poll]));
    const optionsByPoll = new Map<string,any[]>();
    for (const option of options) {
      const key = String(option.poll_id);
      optionsByPoll.set(key,[...(optionsByPoll.get(key)||[]),option]);
    }
    const votesByPoll = new Map(ownVotes.map(vote => [String(vote.poll_id),vote]));
    const published = posts.filter(post => post.status === 'published')
      .sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const output: any[] = [];
    for (const post of published) {
      const player = playerById.get(String(post.player_id));
      const poll = pollById.get(String(post.poll_id));
      const pollOptions = (optionsByPoll.get(String(post.poll_id))||[])
        .sort((a,b) => Number(a.sort_order||0)-Number(b.sort_order||0));
      const base = { ...post, username: player?.username ?? null, avatar_url: player?.avatar_url ?? null,
        poll_question: poll?.question ?? null, poll_status: poll?.status ?? null,
        my_poll_option_id: votesByPoll.get(String(post.poll_id))?.option_id ?? null };
      if (!pollOptions.length) {
        output.push({ ...base, poll_option_id: null, poll_option_text: null,
          poll_option_sort_order: null, poll_option_vote_count: 0 });
      } else {
        for (const option of pollOptions) output.push({
          ...base, poll_option_id: option.id, poll_option_text: option.option_text,
          poll_option_sort_order: option.sort_order, poll_option_vote_count: Number(option.vote_count||0),
        });
      }
    }
    return output;
  },
  loadAllCreatorFeedPostsAdmin: async (p,c) => {
    adminOnly(c);
    const [posts,players] = await Promise.all([rows('creator_feed_posts'),rows('player_profiles')]);
    const playerById = new Map(players.map(player => [String(player.id),player]));
    const status = p.status && p.status !== 'all' ? String(p.status) : '';
    const search = String(p.search||'').trim().toLowerCase();
    const filtered = posts.filter(post => {
      const player = playerById.get(String(post.player_id));
      return (!status || post.status === status)
        && (!search || String(post.caption||'').toLowerCase().includes(search)
          || String(player?.username||'').toLowerCase().includes(search));
    }).sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const offset = Math.max(0,Number(p.offset)||0), take = Math.max(1,Math.min(300,Number(p.limit)||100));
    return filtered.slice(offset,offset+take).map(post => ({
      ...post, username: playerById.get(String(post.player_id))?.username ?? null,
      avatar_url: playerById.get(String(post.player_id))?.avatar_url ?? null, total_count: filtered.length,
    }));
  },
  loadAllPartnerProgramVideosAdmin: async (p,c) => {
    adminOnly(c);
    const [videos,players] = await Promise.all([rows('partner_program_videos'),rows('player_profiles')]);
    const playerById = new Map(players.map(player => [String(player.id),player]));
    const status = p.status && p.status !== 'all' ? String(p.status) : '';
    const search = String(p.search||'').trim().toLowerCase();
    const filtered = videos.filter(video => {
      const player = playerById.get(String(video.player_id));
      return (!status || video.status === status)
        && (!search || String(video.title||'').toLowerCase().includes(search)
          || String(player?.username||'').toLowerCase().includes(search));
    }).sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')));
    const offset = Math.max(0,Number(p.offset)||0), take = Math.max(1,Math.min(300,Number(p.limit)||100));
    return filtered.slice(offset,offset+take).map(video => ({
      ...video, username: playerById.get(String(video.player_id))?.username ?? null,
      avatar_url: playerById.get(String(video.player_id))?.avatar_url ?? null, total_count: filtered.length,
    }));
  },
  loadPartnerProgramVideos: async (p,c) => {
    const [videos,players,profile] = await Promise.all([
      rows('partner_program_videos',where('status','==','published')), rows('player_profiles'), me(c),
    ]);
    const playerById = new Map(players.map(player => [String(player.id),player]));
    const ownLikes = profile
      ? await rows('partner_program_video_likes',where('player_id','==',Number(profile.id)))
      : [];
    const likedIds = new Set(ownLikes.map(like => String(like.video_id)));
    const search = String(p.search||'').trim().toLowerCase();
    const nowAt = Date.now();
    return videos.filter(video => (!video.expires_at || new Date(video.expires_at).getTime() > nowAt)
      && (!search || String(video.title||'').toLowerCase().includes(search)))
      .sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')))
      .slice(0,300).map(video => ({
        ...video, username: playerById.get(String(video.player_id))?.username ?? null,
        avatar_url: playerById.get(String(video.player_id))?.avatar_url ?? null,
        liked_by_me: likedIds.has(String(video.id)),
      }));
  },
  loadPartnerProgramVideo: async (p,c) => {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return [];
    const [video,profile] = await Promise.all([one('partner_program_videos',id),me(c)]);
    if (!video) return [];
    const isOwner = !!profile && String(profile.id) === String(video.player_id);
    const expired = !!video.expires_at && new Date(video.expires_at).getTime() <= Date.now();
    if (!c.isAdmin && !isOwner && (video.status !== 'published' || expired)) return [];
    const [player,like] = await Promise.all([
      one('player_profiles',Number(video.player_id)),
      one('partner_program_video_likes',`${id}_${c.uid}`),
    ]);
    return [{ ...video, username: player?.username ?? null, avatar_url: player?.avatar_url ?? null,
      liked_by_me: !!like }];
  },
  loadPartnerProgramVideoComments: async (p,c) => {
    const videoId = Number(p.videoId);
    if (!Number.isInteger(videoId) || videoId <= 0) return [];
    const [comments,players] = await Promise.all([
      rows('partner_program_video_comments',where('video_id','==',videoId)), rows('player_profiles'),
    ]);
    const playerById = new Map(players.map(player => [String(player.id),player]));
    const sorted = comments.sort((a,b) => String(a.created_at||'').localeCompare(String(b.created_at||'')));
    const offset = Math.max(0,Number(p.offset)||0), take = Math.max(1,Math.min(100,Number(p.limit)||20));
    return sorted.slice(offset,offset+take).map(comment => ({
      ...comment, username: playerById.get(String(comment.player_id))?.username ?? null,
      avatar_url: playerById.get(String(comment.player_id))?.avatar_url ?? null, total_count: sorted.length,
    }));
  },
  loadMyPartnerProgramVideos: async (_p,c) => {
    const profile = await me(c);
    if (!profile) return [];
    return (await rows('partner_program_videos',where('player_id','==',Number(profile.id))))
      .sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')));
  },
  loadCreatorUploadEligibility: async (p,c) => {
    const profile = await me(c);
    if (!profile || (p.playerId != null && String(p.playerId) !== String(profile.id))) return [];
    const uploads = await rows('partner_program_videos',where('player_id','==',Number(profile.id)));
    const latest = uploads.filter(video => video.uploaded_by_role === 'creator')
      .sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];
    const lastAt = latest?.created_at ? new Date(latest.created_at) : null;
    const nextAt = lastAt && !Number.isNaN(lastAt.getTime()) ? new Date(lastAt.getTime()+2*86400000) : null;
    const canUpload = c.isAdmin || !nextAt || nextAt.getTime() <= Date.now();
    return [{
      is_admin: c.isAdmin, is_program_partner: !!profile.is_program_partner,
      last_uploaded_at: latest?.created_at ?? null,
      next_upload_at: c.isAdmin ? null : (nextAt && !Number.isNaN(nextAt.getTime()) ? nextAt.toISOString() : null),
      can_upload_now: c.isAdmin || (!!profile.is_program_partner && canUpload),
    }];
  },

  // ---------------- partner video community interactions ----------------
  addPartnerProgramVideoComment: async (p,c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Create a player profile before commenting.');
    const videoId = Number(p.videoId), comment = String(p.comment||'').trim().slice(0,1000);
    if (!Number.isInteger(videoId) || videoId <= 0 || !comment) throw new Error('Enter a comment.');
    const id = newId(), nowAt = new Date().toISOString();
    const videoRef = doc(db,'partner_program_videos',String(videoId));
    await runTransaction(db,async tx => {
      const videoSnapshot = await tx.get(videoRef);
      if (!videoSnapshot.exists() || videoSnapshot.data().status !== 'published') throw new Error('This video is not available for comments.');
      const video = videoSnapshot.data();
      if (video.expires_at && new Date(video.expires_at).getTime() <= Date.now()) throw new Error('This video has expired.');
      tx.set(doc(db,'partner_program_video_comments',String(id)), {
        id, video_id: videoId, player_id: Number(profile.id), player_uid: c.uid,
        comment, created_at: nowAt,
      });
      tx.update(videoRef, {
        comment_count: Number(video.comment_count||0)+1, last_comment_id: id,
      });
    });
    return { id };
  },
  togglePartnerProgramVideoLike: async (p,c) => {
    const profile = await me(c);
    if (!profile) throw new Error('Create a player profile before liking videos.');
    const videoId = Number(p.videoId);
    if (!Number.isInteger(videoId) || videoId <= 0) throw new Error('Invalid video.');
    const likeRef = doc(db,'partner_program_video_likes',`${videoId}_${c.uid}`);
    const videoRef = doc(db,'partner_program_videos',String(videoId));
    let likedByMe = false;
    await runTransaction(db,async tx => {
      const [videoSnapshot,likeSnapshot] = await Promise.all([tx.get(videoRef),tx.get(likeRef)]);
      if (!videoSnapshot.exists() || videoSnapshot.data().status !== 'published') throw new Error('This video is not available.');
      const video = videoSnapshot.data();
      if (video.expires_at && new Date(video.expires_at).getTime() <= Date.now()) throw new Error('This video has expired.');
      if (likeSnapshot.exists()) {
        tx.delete(likeRef);
        tx.update(videoRef,{like_count:Math.max(0,Number(video.like_count||0)-1)});
        likedByMe = false;
      } else {
        tx.set(likeRef,{id:`${videoId}_${c.uid}`,video_id:videoId,player_id:Number(profile.id),
          player_uid:c.uid,created_at:new Date().toISOString()});
        tx.update(videoRef,{like_count:Number(video.like_count||0)+1});
        likedByMe = true;
      }
    });
    return { id: videoId, liked_by_me: likedByMe };
  },
  recordPartnerProgramVideoView: async (p,c) => {
    const profile = await me(c);
    if (!profile) return { recorded: false };
    const videoId = Number(p.videoId);
    if (!Number.isInteger(videoId) || videoId <= 0) return { recorded: false };
    const viewRef = doc(db,'partner_program_video_views',`${videoId}_${c.uid}`);
    const videoRef = doc(db,'partner_program_videos',String(videoId));
    let recorded = false;
    await runTransaction(db,async tx => {
      const [videoSnapshot,viewSnapshot] = await Promise.all([tx.get(videoRef),tx.get(viewRef)]);
      if (!videoSnapshot.exists() || videoSnapshot.data().status !== 'published') return;
      const video = videoSnapshot.data();
      if (video.expires_at && new Date(video.expires_at).getTime() <= Date.now()) return;
      if (!viewSnapshot.exists()) {
        const nowAt = new Date().toISOString();
        tx.set(viewRef,{id:`${videoId}_${c.uid}`,video_id:videoId,player_id:Number(profile.id),
          player_uid:c.uid,created_at:nowAt});
        tx.update(videoRef,{view_count:Number(video.view_count||0)+1});
        recorded = true;
      }
    });
    return { recorded };
  },
  removeCreatorFeedPost: async (p,c) => {
    adminOnly(c);
    const id = Number(p.postId);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid post.');
    const postRef = doc(db,'creator_feed_posts',String(id));
    const notificationId = newId(), nowAt = new Date().toISOString();
    await runTransaction(db,async tx => {
      const snapshot = await tx.get(postRef);
      if (!snapshot.exists()) throw new Error('Post not found.');
      const post = snapshot.data();
      if (post.status === 'removed') throw new Error('This post has already been removed.');
      tx.update(postRef,{status:'removed',removed_by:c.email,
        removed_reason:String(p.reason||'').trim().slice(0,1000)||null,removed_at:nowAt,updated_at:nowAt});
      tx.set(doc(db,'notifications',String(notificationId)),{
        id:notificationId,player_id:Number(post.player_id),title:'Post removed by admin',
        message:String(p.reason||'').trim()
          ? `Your Creators Feed post was removed. Reason: ${String(p.reason).trim().slice(0,500)}`
          : 'Your Creators Feed post was removed by an administrator.',
        type:'warning',is_read:false,created_at:nowAt,
      });
    });
    return { ok: true };
  },
  removePartnerProgramVideo: async (p,c) => {
    adminOnly(c);
    const id = Number(p.videoId);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid video.');
    const videoRef = doc(db,'partner_program_videos',String(id));
    const notificationId = newId(), nowAt = new Date().toISOString();
    await runTransaction(db,async tx => {
      const snapshot = await tx.get(videoRef);
      if (!snapshot.exists()) throw new Error('Video not found.');
      const video = snapshot.data();
      if (video.status === 'removed') throw new Error('This video has already been removed.');
      tx.update(videoRef,{status:'removed',removed_by:c.email,
        removed_reason:String(p.reason||'').trim().slice(0,1000)||null,removed_at:nowAt,updated_at:nowAt});
      tx.set(doc(db,'notifications',String(notificationId)),{
        id:notificationId,player_id:Number(video.player_id),title:'Video removed by admin',
        message:String(p.reason||'').trim()
          ? `One of your Partner Program videos was removed. Reason: ${String(p.reason).trim().slice(0,500)}`
          : 'One of your Partner Program videos was removed by an administrator.',
        type:'warning',is_read:false,created_at:nowAt,
      });
    });
    return { ok: true };
  },
  reorderSocialMediaAccount: async (p,c) => {
    adminOnly(c);
    const id = Number(p.id), order = Number(p.sortOrder);
    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(order)) throw new Error('Invalid social account order.');
    if (!(await one('social_media_accounts',id))) throw new Error('Social media account not found.');
    await patch('social_media_accounts',id,{sort_order:order});
    return { ok: true };
  },

  // ---------------- monthly approved-deposit reporting (read-only) ----------------
  loadMonthlyDepositReport: async (p, c) => {
    const report = await monthDepositData(p, c);
    const limitRows = Math.max(1, Math.min(500, Number(p.limit) || 100));
    const offset = Math.max(0, Number(p.offset) || 0);
    return report.rows.slice(offset, offset + limitRows).map(row => ({ ...row, total_count: report.rows.length }));
  },
  loadMonthlyDepositReportExport: async (p, c) => (await monthDepositData(p, c)).rows,
  loadMonthlyDepositReportSummary: async (p, c) => {
    const rowsOut = (await monthDepositData(p, c)).rows;
    return [{
      depositor_count: rowsOut.length,
      deposit_count: rowsOut.reduce((sum,row) => sum + row.deposit_count, 0),
      total_deposited: rowsOut.reduce((sum,row) => sum + row.total_deposited, 0),
      total_manual_upi: rowsOut.reduce((sum,row) => sum + row.total_manual_upi, 0),
      total_gateway: rowsOut.reduce((sum,row) => sum + row.total_gateway, 0),
    }];
  },
};

const gw = (p: any, c: Ctx, extra: any) => ({
  ...(p.id ? {} : {}), gateway_name: p.gatewayName, provider: p.provider, ...(typeof p.apiKey === 'string' && p.apiKey.trim() ? { api_key: p.apiKey.trim() } : {}), api_secret: p.apiSecret ?? null, mode: p.mode,
  is_primary: !!p.isPrimary, sort_order: p.sortOrder ?? 0, supports_deposits: !!p.supportsDeposits, supports_payouts: !!p.supportsPayouts,
  is_primary_payout: !!p.isPrimaryPayout, extra_config: p.extraConfig ?? null, updated_by: c.email, ...extra,
});
async function demote(p: any) {
  const all = await rows('payment_gateway_settings');
  await Promise.all(all.filter(g => g.id !== p.id && ((p.isPrimary && g.is_primary) || (p.isPrimaryPayout && g.is_primary_payout)))
    .map(g => patch('payment_gateway_settings', g.id, { ...(p.isPrimary ? { is_primary: false } : {}), ...(p.isPrimaryPayout ? { is_primary_payout: false } : {}) })));
}
