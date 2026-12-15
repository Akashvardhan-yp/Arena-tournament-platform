import { apiRequest } from '../phpApi';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; staffPermissions: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

const snake = (value: any): any => {
  if (Array.isArray(value)) return value.map(snake);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.replace(/[A-Z]/g, m => '_' + m.toLowerCase()), snake(item)]));
};
const id = (p: any, ...keys: string[]) => { for (const key of keys) if (p?.[key] != null) return Number(p[key]); return 0; };
const data = (p: any) => JSON.stringify(snake(p || {}));
const get = async (path: string, key?: string) => { const r: any = await apiRequest(path); return key ? (r[key] ?? []) : r; };
const post = (path: string, p: any = {}) => apiRequest(path, { method: 'POST', body: data(p) });
const patch = (path: string, p: any = {}) => apiRequest(path, { method: 'PATCH', body: data(p) });
const put = (path: string, p: any = {}) => apiRequest(path, { method: 'PUT', body: data(p) });
const del = (path: string) => apiRequest(path, { method: 'DELETE' });
const site = () => get('site');
const adminSite = () => get('admin/site');

const direct: Record<string, Handler> = {
  loadMyProfile: async () => { const r: any = await get('profile/me'); return r.profile ? [{ ...r.profile, status: r.profile.account_status }] : []; },
  createMyProfile: async () => { const r: any = await get('profile/me'); return r.profile ? [r.profile] : []; },
  updateMyProfile: async p => patch('profile/me', p),
  loadGames: async () => get('games', 'games'),
  loadAllGames: async () => get('admin/games', 'games'),
  loadGameModes: async p => get('games/' + id(p, 'gameId', 'game_id') + '/modes', 'modes'),
  loadTournaments: async () => get('tournaments', 'tournaments'),
  loadTournamentById: async p => { const r: any = await get('tournaments/' + id(p, 'id', 'tournamentId')); return r.tournament ? [r.tournament] : []; },
  createTournament: async p => post('admin/tournaments', p),
  updateTournament: async p => patch('admin/tournaments/' + id(p, 'id', 'tournamentId'), p),
  loadMatchesByTournament: async p => get('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/matches', 'matches'),
  createMatch: async p => post('admin/tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/matches', p),
  uploadMatchResults: async p => post('admin/matches/' + id(p, 'matchId', 'match_id', 'id') + '/result', p),
  updateMatchResult: async p => post('admin/matches/' + id(p, 'matchId', 'match_id', 'id') + '/result', p),
  confirmPaidSlotBooking: async p => post('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/book', p),
  confirmFreeSlotBooking: async p => post('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/book', p),
  lockSlots: async p => post('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/hold-slots', { slot_numbers: p.slotNumbers || p.slot_numbers }),
  releaseSlotLocks: async p => del('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/hold-slots'),
  loadTournamentSlots: async p => { const r: any = await get('tournaments/' + id(p, 'tournamentId', 'tournament_id')); return [...(r.slots || []).map((x: any) => ({ ...x, slot_status: 'booked' })), ...(r.reserved_slots || []).map((x: any) => ({ ...x, slot_status: 'reserved' })), ...(r.locked_slots || []).map((x: any) => ({ ...x, slot_status: 'locked' }))]; },
  loadMyRegistration: async p => { const r: any = await get('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/my-registration'); return r.registration ? [r.registration] : []; },
  loadRegistrationsByTournament: async p => get('admin/tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/registrations', 'registrations'),
  reserveAllSlots: async p => post('admin/tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/reserve-all', p),
  deleteTournament: async p => del('admin/tournaments/' + id(p, 'id', 'tournamentId')),
  loadMatchResults: async p => get('matches/' + id(p, 'matchId', 'match_id') + '/results', 'results'),
  loadNotificationsByPlayer: async () => get('notifications', 'notifications'),
  markNotificationRead: async p => patch('notifications/' + id(p, 'id', 'notificationId') + '/read'),
  loadMyReferralInfo: async () => { const r: any = await get('profile/referrals'); return [r]; },
  loadReferralLeaderboard: async () => { const r: any = await get('profile/referrals'); return [r]; },
  loadAllArenaPassPlans: async () => get('arena-pass/plans', 'plans'),
  loadArenaPassPlan: async () => get('arena-pass/plans', 'plans'),
  loadMyArenaPassSubscription: async () => { const r: any = await get('arena-pass/status'); return r.subscription ? [r.subscription] : []; },
  loadMyPassCoupons: async () => get('arena-pass/coupons', 'coupons'),
  subscribeArenaPass: async p => post('arena-pass/subscribe', p),
  cancelArenaPassSubscription: async () => post('arena-pass/cancel'),
  loadStoreCategories: async () => get('store/products', 'categories'),
  loadStoreProducts: async () => get('store/products', 'products'),
  loadMyWishlist: async () => get('store/wishlist', 'items'),
  loadMyWishlistProductIds: async () => (await get('store/wishlist', 'items')).map((x: any) => Number(x.product_id)),
  addToWishlist: async p => post('store/wishlist/' + id(p, 'productId', 'product_id')),
  removeFromWishlist: async p => del('store/wishlist/' + id(p, 'productId', 'product_id')),
  loadMyAddresses: async () => get('store/addresses', 'addresses'),
  createAddress: async p => post('store/addresses', p),
  updateAddress: async p => post('store/addresses', p),
  setDefaultAddress: async p => post('store/addresses', { ...p, is_default: true }),
  loadMyStoreOrders: async () => get('store/orders', 'orders'),
  loadAllStoreOrders: async () => get('admin/store/orders', 'orders'),
  updateStoreOrderStatus: async p => patch('admin/store/orders/' + id(p, 'id', 'orderId'), p),
  loadCouponBrands: async () => get('coupons/brands', 'brands'),
  loadMyCouponOrders: async () => get('coupons/orders', 'orders'),
  loadAllCouponOrders: async () => get('admin/coupons/orders', 'orders'),
  fulfillCouponOrder: async p => post('admin/coupons/orders/' + id(p, 'id', 'orderId') + '/fulfill', p),
  markCouponOrderFailed: async p => post('admin/coupons/orders/' + id(p, 'id', 'orderId') + '/reject', p),
  loadCommunityPosts: async () => get('community/posts', 'posts'),
  createCommunityPost: async p => post('community/posts', p),
  loadGiveaways: async () => get('community/giveaways', 'giveaways'),
  enterGiveaway: async p => post('community/giveaways/' + id(p, 'giveawayId', 'giveaway_id', 'id') + '/enter'),
  loadMyConversation: async () => { const r: any = await get('support/messages'); return r.conversation ? [r.conversation] : []; },
  loadMessagesByConversation: async () => get('support/messages', 'messages'),
  sendPlayerMessage: async p => post('support/messages', { body: p.body || p.message }),
  createMyConversation: async p => post('support/messages', { body: p.message || p.body || 'Hello, I need support.' }),
  loadEconomySettings: async () => { const r: any = await get('admin/economy-settings'); return r.settings ? [r.settings] : []; },
  loadWalletBalance: async () => { const r: any = await get('wallet/summary'); return [r]; },
  loadWalletByPlayer: async p => { const r: any = await get('admin/players/' + id(p, 'playerId', 'userId') + '/wallet'); return [r.wallet]; },
  loadWalletDailyActivity: async () => get('wallet/transactions', 'transactions'),
  loadAllWalletRequests: async () => get('admin/wallet/requests', 'requests'),
  loadPendingDeposits: async () => get('admin/wallet/deposits', 'deposits'),
  loadAllPaymentGatewaySettings: async () => get('admin/wallet/payment-settings', 'settings'),
  loadAllUpiSettings: async () => get('admin/wallet/upi-settings', 'settings'),
  loadMyPartnerProgramApplication: async () => { const r: any = await get('partner-program/status'); return r.application ? [r.application] : []; },
  submitPartnerProgramApplication: async p => post('partner-program/apply', p),
  loadPartnerProgramVideos: async () => get('partner-program/videos', 'videos'),
  uploadPartnerProgramVideo: async p => post('partner-program/videos', p),
  addPartnerProgramVideoComment: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/comments', p),
  togglePartnerProgramVideoLike: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/like'),
  recordPartnerProgramVideoView: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/view'),
  loadSiteSettings: async () => { const r: any = await site(); return r.site ? [r.site] : []; },
  saveSiteSettings: async p => patch('admin/site/settings', p),
  loadSiteFaqItems: async () => get('site').then((r: any) => r.faqs || []),
  loadActiveFaqItems: async () => get('site').then((r: any) => r.faqs || []),
  loadAllFaqItems: async () => adminSite().then((r: any) => r.faqs || []),
  loadContactInfo: async () => { const r: any = await site(); return r.contact ? [r.contact] : []; },
  loadSiteGames: async () => get('site').then((r: any) => r.games || []),
  loadSocialLinks: async () => get('site').then((r: any) => r.social_links || []),
  loadStatTiles: async () => get('site').then((r: any) => r.stat_tiles || []),
  loadTrustBadges: async () => get('site').then((r: any) => r.trust_badges || []),
  loadTournamentCategories: async () => get('site').then((r: any) => r.tournament_categories || []),
  loadFeaturedTournament: async () => { const r: any = await site(); return r.featured_tournament ? [r.featured_tournament] : []; },
  saveFeaturedTournament: async p => patch('admin/site/featured-tournament', p),
  loadPartnerProgram: async () => get('site').then((r: any) => r.partner_program || []),
  savePartnerProgram: async p => patch('admin/site/partner-program', p),
  loadPartnerBenefits: async () => get('site').then((r: any) => r.partner_benefits || []),
  loadRecommendedFeatures: async () => get('site').then((r: any) => r.recommended_features || []),
  loadOtherPlatformsDrawbacks: async () => get('site').then((r: any) => r.other_platforms_drawbacks || []),
  loadLatestAppVersion: async () => { const r: any = await site(); return r.latest_android ? [r.latest_android] : []; },
  loadActivePartners: async () => get('site').then((r: any) => r.partners || []),
  loadAllPlayers: async () => get('admin/players', 'players'),
  updatePlayerStatus: async p => patch('admin/players/' + id(p, 'userId', 'user_id', 'id') + '/status', p),
  loadAllConversations: async () => get('admin/community/support', 'conversations'),
  loadAllPartnerProgramVideosAdmin: async () => get('admin/partner-program/videos', 'videos'),
  loadPartnerProgramApplications: async () => get('admin/partner-program/applications', 'applications'),
  reviewPartnerProgramApplication: async p => post('admin/partner-program/applications/' + id(p, 'id', 'applicationId') + '/review', p),
  loadAllStoreProducts: async () => get('admin/store/products', 'products'),
  loadTournamentSchedules: async () => get('admin/tournament-schedules', 'schedules'),
  saveTournamentSchedule: async p => p?.id ? put('admin/tournament-schedules/' + id(p, 'id'), p) : post('admin/tournament-schedules', p),
  deleteTournamentSchedule: async p => del('admin/tournament-schedules/' + id(p, 'id', 'scheduleId')),
  generateScheduledTournaments: async p => post('admin/tournament-schedules/' + id(p, 'scheduleId', 'schedule_id') + '/generate', p),
  generateDailyRuns: async p => post('admin/tournament-schedules/generate', p),
  loadAllGameModes: async p => { const r: any = await get('admin/games', 'games'); return (r.find((g: any) => Number(g.id) === id(p, 'gameId', 'game_id'))?.modes || []); },
};

export const HANDLERS: Record<string, Handler> = new Proxy(direct, {
  get(target, property: string | symbol) {
    if (typeof property !== 'string') return undefined;
    if (property in target) return target[property];
    return async (params: any = {}) => apiRequest('actions/' + encodeURIComponent(property), {
      method: 'POST',
      body: JSON.stringify(params || {}),
    });
  },
});
