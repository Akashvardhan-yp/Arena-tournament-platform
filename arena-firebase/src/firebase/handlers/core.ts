import { orderBy, where, limit } from 'firebase/firestore';
import { call } from '../config';
import { rows, one, put, patch, newId } from '../db';
import type { Ctx, Handler } from './index';

const adminOnly = (c: Ctx) => { if (!c.isAdmin) throw new Error('Admins only'); };
const me = async (c: Ctx) => (await rows('player_profiles', where('user_email', '==', c.email), limit(1)))[0];
const singleton = (id: string, dflt: any = {}) => async () => [{ ...dflt, ...((await one('settings', id)) ?? {}) }];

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

    let code = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      code = 'AP-' + Math.random().toString(36).slice(2, 9).toUpperCase();
      if (!(await rows('player_profiles', where('referral_code', '==', code), limit(1))).length) break;
      code = '';
    }
    if (!code) throw new Error('Could not generate a referral code. Please try again.');

    const id = await put('player_profiles', {
      id: newId(),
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
    });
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
  loadTournaments: async (p, c) => {
    const [tournaments, games, modes, registrations, profile] = await Promise.all([
      rows('tournaments'), rows('games'), rows('game_modes'), rows('registrations'), me(c),
    ]);
    const gameById = new Map(games.map(g => [String(g.id), g]));
    const modeById = new Map(modes.map(m => [String(m.id), m]));
    return tournaments
      .filter(t => !p.gameId || String(t.game_id) === String(p.gameId))
      .filter(t => !p.status || String(t.status) === String(p.status))
      .filter(t => !p.modeId || String(t.mode_id) === String(p.modeId))
      .sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured)
        || (a.start_time ? new Date(a.start_time).getTime() : Infinity) - (b.start_time ? new Date(b.start_time).getTime() : Infinity))
      .map(t => {
        const game = gameById.get(String(t.game_id));
        const mode = modeById.get(String(t.mode_id));
        const reg = registrations.filter(r => String(r.tournament_id) === String(t.id));
        const canSeeRoom = c.isAdmin || (!!profile && reg.some(r => String(r.player_id) === String(profile.id)));
        return {
          ...t,
          room_id: canSeeRoom ? t.room_id ?? null : null,
          room_password: canSeeRoom ? t.room_password ?? null : null,
          game_name: game?.name ?? null,
          game_slug: game?.slug ?? null,
          game_icon_url: game?.icon_url ?? null,
          mode_name: mode?.name ?? null,
          mode_type: mode?.mode_type ?? null,
          team_size: mode?.team_size ?? t.team_size_override ?? 1,
          registered_count: reg.length,
        };
      });
  },
  loadTournamentById: async (p, c) => {
    const t = await one('tournaments', p.id);
    if (!t) return [];
    const [game, mode, registrations, profile] = await Promise.all([
      one('games', t.game_id), t.mode_id ? one('game_modes', t.mode_id) : Promise.resolve(null),
      rows('registrations', where('tournament_id', '==', Number(p.id))), me(c),
    ]);
    const canSeeRoom = c.isAdmin || (!!profile && registrations.some(r => String(r.player_id) === String(profile.id)));
    return [{
      ...t,
      room_id: canSeeRoom ? t.room_id ?? null : null,
      room_password: canSeeRoom ? t.room_password ?? null : null,
      game_name: game?.name ?? null,
      game_slug: game?.slug ?? null,
      game_icon_url: game?.icon_url ?? null,
      mode_name: mode?.name ?? null,
      mode_type: mode?.mode_type ?? null,
      team_size: mode?.team_size ?? t.team_size_override ?? 1,
      registered_count: registrations.length,
    }];
  },
  loadRegistrationsByTournament: async p => {
    const [registrations, players, subscriptions] = await Promise.all([
      rows('registrations', where('tournament_id', '==', Number(p.tournamentId))),
      rows('player_profiles'),
      rows('arena_pass_subscriptions', where('status', '==', 'active')),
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
    const activeLocks = locks.filter(l => new Date(l.expires_at).getTime() > Date.now()).map(l => ({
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
  loadContentBlocks: async () => (await rows('content_blocks'))
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)),
  loadDailyQuest: async (p, c) => {
    const profile = await me(c);
    if (!profile) return [];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const isToday = (value: any) => {
      if (!value) return false;
      const date = new Date(value);
      return !Number.isNaN(date.getTime()) && date >= start && date < end;
    };
    const [quests, registrations, results, matches, coinTransactions] = await Promise.all([
      rows('daily_quests', where('player_id', '==', profile.id)),
      rows('registrations', where('player_id', '==', profile.id)),
      rows('match_results', where('player_id', '==', profile.id)),
      rows('matches', where('updated_at', '>=', start.toISOString()), where('updated_at', '<', end.toISOString())),
      rows('coin_transactions', where('player_id', '==', profile.id)),
    ]);
    const todayKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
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
      join_count: registrations.filter(r => isToday(r.registered_at)).length,
      win_count: resultsToday.filter(r => Number(r.rank_position) <= 3).length,
      kill_count: resultsToday.reduce((sum, r) => sum + (Number(r.kills) || 0), 0),
      coin_balance: activeCoins.reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
    }];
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
      const t = await one('tournaments', r.tournament_id);
      if (t && !t.is_sunday_special && Number(t.entry_fee || 0) === 0
        && ['upcoming', 'live'].includes(t.status)) {
        return [{ id: r.id, tournament_id: r.tournament_id, title: t.title }];
      }
    }
    return [];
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
    const [posts, polls, options, votes, profile] = await Promise.all([
      rows('community_posts'), rows('polls'), rows('poll_options'), rows('poll_votes'), me(c),
    ]);
    const pollById = new Map(polls.map(x => [String(x.id), x]));
    const optsByPoll = new Map<string, any[]>();
    for (const option of options) {
      const key = String(option.poll_id);
      optsByPoll.set(key, [...(optsByPoll.get(key) || []), option]);
    }
    const countByOption = new Map<string, number>();
    const myVotes = new Map<string, any>();
    for (const vote of votes) {
      countByOption.set(String(vote.option_id), (countByOption.get(String(vote.option_id)) || 0) + 1);
      if (profile && String(vote.player_id) === String(profile.id)) myVotes.set(String(vote.poll_id), vote);
    }
    const result: any[] = [];
    const orderedPosts = posts.sort((a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned)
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
  loadNotificationsByPlayer: async (p, c) => {
    const pr = await me(c); if (!pr) return [];
    return rows('notifications', where('player_id', '==', pr.id), orderBy('created_at', 'desc'), limit(50));
  },
  loadAllPlayers: async (p, c) => {
    adminOnly(c);
    const q = String(p.search || '').toLowerCase();
    const all = (await rows('player_profiles', orderBy('created_at', 'desc')))
      .filter(r => !q || r.username?.toLowerCase().includes(q) || r.user_email?.toLowerCase().includes(q));
    return all.slice(p.offset ?? 0, (p.offset ?? 0) + (p.limit ?? 20)).map(r => ({ ...r, total_count: all.length }));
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
  createWalletRequest: async p => [await call('requestWithdrawal', p)],
  cancelWithdrawalRequest: async p => call('cancelWithdrawal', { id: p.id }),
  completeDueTransfers: async () => [], // wallet-to-wallet transfers: not ported yet

  // ---------------- deposits: manual UPI + any gateway ----------------
  loadDepositModeSetting: singleton('deposit_mode', { deposit_mode: 'gateway' }),
  updateDepositModeSetting: async (p, c) => { adminOnly(c); await put('settings', { id: 'deposit_mode', deposit_mode: p.depositMode ?? p.mode, updated_by: c.email }); },
  reserveDepositUpi: async () => [await call('pickUpi')],
  reserveDepositGateway: async () => [await call('pickGateway')],
  createDepositRequest: async p => [await call('submitDeposit', {
    amount: p.amount, clientRef: p.clientRef, method: p.isManualUpi ? 'manual_upi' : 'gateway', upiId: p.upiId,
    payerUpiId: p.payerUpiId, utrNumber: p.utrNumber, paymentGatewayId: p.paymentGatewayId, sessionExpiresAt: p.sessionExpiresAt })],
  reviewDepositRequest: async (p, c) => { adminOnly(c); await call('reviewDeposit', { id: p.id, status: p.status }); },

  // ---------------- admin wallet + gateways ----------------
  loadAllWalletRequests: async (p, c) => {
    adminOnly(c);
    const [tx, players] = await Promise.all([rows('wallet_transactions', orderBy('created_at', 'desc'), limit(500)), rows('player_profiles')]);
    const by = new Map(players.map(x => [x.id, x]));
    return tx.filter(t => ['deposit', 'withdrawal'].includes(t.type) && (!p.status || t.status === p.status))
      .map(t => ({ ...t, username: by.get(t.player_id)?.username, user_email: by.get(t.player_id)?.user_email, matches_since_deposit: 0 }));
  },
  reviewWalletRequest: async (p, c) => { adminOnly(c); await call('reviewWithdrawal', { id: p.id, status: p.status, redeemCode: p.redeemCode }); },
  loadAllPaymentGatewaySettings: async (p, c) => { adminOnly(c); return (await rows('payment_gateway_settings')).sort((a, b) => a.sort_order - b.sort_order); },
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
};

const gw = (p: any, c: Ctx, extra: any) => ({
  ...(p.id ? {} : {}), gateway_name: p.gatewayName, provider: p.provider, api_key: p.apiKey, api_secret: p.apiSecret ?? null, mode: p.mode,
  is_primary: !!p.isPrimary, sort_order: p.sortOrder ?? 0, supports_deposits: !!p.supportsDeposits, supports_payouts: !!p.supportsPayouts,
  is_primary_payout: !!p.isPrimaryPayout, extra_config: p.extraConfig ?? null, updated_by: c.email, ...extra,
});
async function demote(p: any) {
  const all = await rows('payment_gateway_settings');
  await Promise.all(all.filter(g => g.id !== p.id && ((p.isPrimary && g.is_primary) || (p.isPrimaryPayout && g.is_primary_payout)))
    .map(g => patch('payment_gateway_settings', g.id, { ...(p.isPrimary ? { is_primary: false } : {}), ...(p.isPrimaryPayout ? { is_primary_payout: false } : {}) })));
}
