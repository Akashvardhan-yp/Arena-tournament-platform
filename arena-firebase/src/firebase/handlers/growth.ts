import { where, orderBy, limit } from 'firebase/firestore';
import { call } from '../config';
import { rows, one, put } from '../db';
import type { Ctx, Handler } from './index';

const adminOnly = (c: Ctx) => { if (!c.isAdmin) throw new Error('Admins only'); };
const me = async (c: Ctx) => (await rows('player_profiles', where('user_email', '==', c.email), limit(1)))[0];

export const DEFAULT_ECONOMY = {
  deposit_fee_percent: 0.52, withdrawal_fee_percent: 0.52, transfer_fee_percent: 0.52,
  min_deposit: 51, max_deposit: 200000, min_withdrawal: 50, withdrawal_cancel_minutes: 150, min_balance_after_withdrawal: 0,
  daily_withdrawal_amount_cap: 2000, daily_withdrawal_request_cap: 2,
  bonus: { signup_bonus: 0, deposit_bonus_percent: 0, deposit_bonus_min_deposit: 100, deposit_bonus_max: 100, max_bonus_percent_per_entry: 50, expiry_days: 30 },
  referral: { referrer_signup_reward: 10, referred_signup_reward: 10, first_deposit_reward: 0, first_deposit_min: 100, leaderboard_enabled: true,
    leaderboard_rewards: [{ rank: 1, reward: 1000 }, { rank: 2, reward: 500 }, { rank: 3, reward: 250 }] },
  affiliate: { enabled: true, rate_per_1000_views: 50, min_views: 500, max_payout_per_video: 2000, window_days: 30, max_videos_per_user: 5, payout_bucket: 'winnings', require_approval: true },
};
const merge = (s: any = {}) => ({ ...DEFAULT_ECONOMY, ...s,
  bonus: { ...DEFAULT_ECONOMY.bonus, ...s.bonus }, referral: { ...DEFAULT_ECONOMY.referral, ...s.referral }, affiliate: { ...DEFAULT_ECONOMY.affiliate, ...s.affiliate } });

export const growth: Record<string, Handler> = {
  loadEconomySettings: async () => [merge(await one('settings', 'economy'))],
  saveEconomySettings: async (p, c) => { adminOnly(c); await put('settings', { ...p.settings, id: 'economy', updated_by: c.email }); },
  searchPlayersForBonus: async (p, c) => {
    adminOnly(c); const q = String(p.search || '').toLowerCase(); if (q.length < 2) return [];
    return (await rows('player_profiles')).filter(r => r.username?.toLowerCase().includes(q) || r.user_email?.toLowerCase().includes(q))
      .slice(0, 8).map(r => ({ id: r.id, username: r.username, user_email: r.user_email }));
  },
  grantBonus: async (p, c) => { adminOnly(c); return call('grantBonus', { playerId: p.playerId, amount: p.amount, note: p.note }); },

  loadReferralLeaderboard: async (p, c) => {
    const r: any = await call('getReferralLeaderboard', { month: p.month });
    const pr = await me(c);
    const mine = pr ? (await rows('referrals', where('referrer_player_id', '==', pr.id))) : [];
    return [{ ...r, my_code: pr?.referral_code, my_player_id: pr?.id, my_total: mine.length,
      my_month: mine.filter(x => x.qualified_month === r.month).length }];
  },
  closeReferralMonth: async (p, c) => { adminOnly(c); return call('adminCloseReferralMonth', { month: p.month }); },

  loadMyAffiliateVideos: async (p, c) => {
    const pr = await me(c); if (!pr) return [];
    return rows('affiliate_videos', where('player_id', '==', pr.id), orderBy('created_at', 'desc'));
  },
  submitAffiliateVideo: async p => call('submitAffiliateVideo', { url: p.url }),
  loadAllAffiliateVideos: async (p, c) => { adminOnly(c); return rows('affiliate_videos', orderBy('created_at', 'desc'), limit(300)); },
  reviewAffiliateVideo: async (p, c) => { adminOnly(c); return call('reviewAffiliateVideo', { id: p.id, status: p.status }); },
  syncAffiliateViews: async (p, c) => { adminOnly(c); return call('adminSyncAffiliate'); },
  saveYoutubeApiKey: async (p, c) => { adminOnly(c); await put('settings_private', { id: 'youtube', api_key: p.apiKey }); },
  loadYoutubeKeyStatus: async (p, c) => { adminOnly(c); const k = await one('settings_private', 'youtube'); return [{ configured: !!k?.api_key }]; },
};
