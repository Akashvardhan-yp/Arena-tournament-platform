import { where, orderBy, limit } from 'firebase/firestore';
import { call } from '../config';
import { rows, one, put, remove } from '../db';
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
  saveEconomySettings: async (p, c) => {
    adminOnly(c);
    const settings = merge(p?.settings || {});
    const finite = (value: any) => typeof value === 'number' && Number.isFinite(value);
    const nonNegative = [
      'min_deposit', 'max_deposit', 'min_withdrawal', 'withdrawal_cancel_minutes',
      'min_balance_after_withdrawal', 'daily_withdrawal_amount_cap', 'daily_withdrawal_request_cap',
    ];
    if (![settings.deposit_fee_percent, settings.withdrawal_fee_percent, settings.transfer_fee_percent]
      .every((value: any) => finite(value) && value >= 0 && value <= 100)) {
      throw new Error('Fee percentages must be between 0 and 100.');
    }
    if (nonNegative.some(key => !finite(settings[key]) || settings[key] < 0)) {
      throw new Error('Economy limits must be valid non-negative numbers.');
    }
    if (settings.min_deposit <= 0 || settings.max_deposit < settings.min_deposit) {
      throw new Error('Maximum deposit must be greater than or equal to the minimum deposit.');
    }
    if (!Number.isInteger(settings.withdrawal_cancel_minutes) || settings.withdrawal_cancel_minutes > 1440
      || !Number.isInteger(settings.daily_withdrawal_request_cap) || settings.daily_withdrawal_request_cap < 1
      || !Number.isInteger(settings.daily_withdrawal_amount_cap)) {
      throw new Error('Withdrawal time and daily limits must be valid whole numbers.');
    }
    const bonus = settings.bonus;
    if (![bonus.signup_bonus, bonus.deposit_bonus_min_deposit, bonus.deposit_bonus_max,
      bonus.max_bonus_percent_per_entry].every((value: any) => finite(value) && value >= 0)
      || !finite(bonus.deposit_bonus_percent) || bonus.deposit_bonus_percent < 0 || bonus.deposit_bonus_percent > 100
      || !Number.isInteger(bonus.expiry_days) || bonus.expiry_days < 1 || bonus.expiry_days > 365
      || bonus.max_bonus_percent_per_entry > 100) {
      throw new Error('Check the bonus values. Percentages must be 0–100 and expiry must be 1–365 days.');
    }
    const referral = settings.referral;
    if (![referral.referrer_signup_reward, referral.referred_signup_reward, referral.first_deposit_reward,
      referral.first_deposit_min].every((value: any) => finite(value) && value >= 0)) {
      throw new Error('Referral rewards and minimum deposit must be valid non-negative amounts.');
    }
    if (!Array.isArray(referral.leaderboard_rewards) || referral.leaderboard_rewards.length > 20
      || referral.leaderboard_rewards.some((item: any) => !Number.isInteger(item.rank) || item.rank < 1
        || !finite(item.reward) || item.reward < 0)
      || new Set(referral.leaderboard_rewards.map((item: any) => item.rank)).size !== referral.leaderboard_rewards.length) {
      throw new Error('Leaderboard rewards must have unique positive ranks and non-negative rewards.');
    }
    const affiliate = settings.affiliate;
    if (![affiliate.rate_per_1000_views, affiliate.min_views, affiliate.max_payout_per_video,
      affiliate.window_days, affiliate.max_videos_per_user].every((value: any) => finite(value) && value >= 0)
      || !Number.isInteger(affiliate.min_views) || !Number.isInteger(affiliate.window_days)
      || affiliate.window_days < 1 || affiliate.window_days > 365
      || !Number.isInteger(affiliate.max_videos_per_user)
      || !['winnings', 'bonus'].includes(affiliate.payout_bucket)) {
      throw new Error('Check the affiliate reward values and payout bucket.');
    }
    await put('settings', { ...settings, id: 'economy', updated_by: c.email, updated_at: new Date().toISOString() });
    return { ok: true };
  },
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

  // ---------------- partner and public social content management ----------------
  loadAllPartners: async (_p,c) => { adminOnly(c); return rows('partners', orderBy('sort_order','asc')); },
  loadAllSocialMediaAccounts: async (_p,c) => { adminOnly(c); return rows('social_media_accounts', orderBy('sort_order','asc')); },
  loadActiveSocialMediaAccounts: async () => (await rows('social_media_accounts')).filter(x=>x.is_active===true).sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)),
  createPartner: async (p,c) => {
    adminOnly(c); const name=String(p.name||'').trim().slice(0,100);
    if(!name) throw new Error('Partner name is required');
    const id=Date.now()*1000+Math.floor(Math.random()*1000);
    await put('partners',{id,name,description:String(p.description||'').slice(0,1000),website_url:p.websiteUrl||null,logo_url:p.logoUrl||null,sort_order:Number(p.sortOrder)||0,is_active:true});
    return {id};
  },
  updatePartner: async (p,c) => {
    adminOnly(c); const id=Number(p.id), previous=await one('partners',id);
    if(!previous) throw new Error('Partner not found');
    const name=String(p.name||'').trim().slice(0,100); if(!name) throw new Error('Partner name is required');
    await put('partners',{...previous,id,name,description:String(p.description||'').slice(0,1000),website_url:p.websiteUrl||null,logo_url:p.logoUrl||null,updated_at:new Date().toISOString()});
    return {ok:true};
  },
  deletePartner: async (p,c) => { adminOnly(c); await remove('partners',Number(p.id)); return {ok:true}; },
  setPartnerActive: async (p,c) => { adminOnly(c); const id=Number(p.id), old=await one('partners',id); if(!old) throw new Error('Partner not found'); await put('partners',{...old,is_active:!!p.isActive}); return {ok:true}; },
  createSocialMediaAccount: async (p,c) => {
    adminOnly(c); const platform=String(p.platform||'').trim().slice(0,60); if(!platform) throw new Error('Platform name is required');
    const id=Date.now()*1000+Math.floor(Math.random()*1000);
    await put('social_media_accounts',{id,platform,description:String(p.description||'').slice(0,500),profile_url:p.profileUrl||null,website_url:p.websiteUrl||null,logo_url:p.logoUrl||null,sort_order:Number(p.sortOrder)||0,is_active:true});
    return {id};
  },
  updateSocialMediaAccount: async (p,c) => {
    adminOnly(c); const id=Number(p.id), old=await one('social_media_accounts',id); if(!old) throw new Error('Social account not found');
    const platform=String(p.platform||'').trim().slice(0,60); if(!platform) throw new Error('Platform name is required');
    await put('social_media_accounts',{...old,id,platform,description:String(p.description||'').slice(0,500),profile_url:p.profileUrl||null,website_url:p.websiteUrl||null,logo_url:p.logoUrl||null});
    return {ok:true};
  },
  deleteSocialMediaAccount: async (p,c) => { adminOnly(c); await remove('social_media_accounts',Number(p.id)); return {ok:true}; },
  setSocialMediaAccountActive: async (p,c) => { adminOnly(c); const id=Number(p.id), old=await one('social_media_accounts',id); if(!old) throw new Error('Social account not found'); await put('social_media_accounts',{...old,is_active:!!p.isActive}); return {ok:true}; },
  loadAllPlatformTerms: async (_p,c) => { adminOnly(c); return rows('platform_terms',orderBy('version','desc')); },
  publishPlatformTerms: async (p,c) => {
    adminOnly(c); const content=String(p.content||'').trim(); if(!content) throw new Error('Terms content cannot be empty');
    const versions=await rows('platform_terms'), version=Math.max(0,...versions.map(v=>Number(v.version)||0))+1;
    for(const old of versions.filter(v=>v.is_active)) await put('platform_terms',{...old,is_active:false});
    const id=Date.now()*1000+Math.floor(Math.random()*1000);
    await put('platform_terms',{id,version,content,is_active:true,created_by:c.email,created_at:new Date().toISOString()});
    return {id,version};
  },
  loadPartnerProgram: async () => rows('partner_program',orderBy('id','asc'),limit(1)),
  savePartnerProgram: async (p,c) => {
    adminOnly(c); const id=Number(p.id), old=await one('partner_program',id); if(!old) throw new Error('Partner program settings not found');
    await put('partner_program',{...old,id,headline:String(p.headline||'').slice(0,160),description:String(p.description||'').slice(0,2000),cta_label:String(p.ctaLabel||'').slice(0,60),cta_url:p.ctaUrl||null});
    return {ok:true};
  },
};
