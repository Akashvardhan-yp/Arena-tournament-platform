import { orderBy, where, limit } from 'firebase/firestore';
import { call } from '../config';
import { rows, one, put, patch } from '../db';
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
    const existing = await rows('player_profiles', where('user_email', '==', c.email), limit(1));
    if (existing[0]) return existing[0];
    const referredBy = p.referredByCode
      ? (await rows('player_profiles', where('referral_code', '==', String(p.referredByCode)), limit(1)))[0]
      : null;
    const id = await put('player_profiles', {
      uid: c.uid,
      user_email: c.email,
      username: String(p.username || c.email.split('@')[0]).slice(0, 32),
      avatar_url: p.avatarUrl ?? null,
      bio: null,
      favorite_game_id: null,
      referral_code: 'AP-' + Math.random().toString(36).slice(2, 9).toUpperCase(),
      referred_by_player_id: referredBy?.id ?? null,
    });
    return one('player_profiles', id);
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
