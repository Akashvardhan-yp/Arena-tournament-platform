import { apiRequest, uploadArenaMediaImage } from '../phpApi';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; staffPermissions: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

const snake = (value: any): any => {
  if (Array.isArray(value)) return value.map(snake);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.replace(/[A-Z]/g, m => '_' + m.toLowerCase()), snake(item)]));
};
const id = (p: any, ...keys: string[]) => { for (const key of keys) if (p?.[key] != null) return Number(p[key]); return 0; };
const data = (p: any) => JSON.stringify(snake(p || {}));
const tournamentPayload = (p: any = {}) => {
  const payload = snake(p);
  if (p.entryFee != null || p.entry_fee != null) payload.entry_fee_paise = Math.round(Number(p.entryFee ?? p.entry_fee) * 100);
  if (p.prizePool != null || p.prize_pool != null) payload.prize_pool_paise = Math.round(Number(p.prizePool ?? p.prize_pool) * 100);
  return payload;
};
const stableRequestScope = (value: unknown): string => {
  const input = JSON.stringify(value ?? null);
  // Two independent 32-bit non-cryptographic hashes make the browser storage
  // scope stable while keeping the collision probability negligible here.
  let first = 2166136261;
  let second = 0x9e3779b9;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 2246822519);
    second ^= second >>> 13;
  }
  return (first >>> 0).toString(16).padStart(8, '0') + (second >>> 0).toString(16).padStart(8, '0');
};

/**
 * Keep one client-generated key until the server confirms success. If a mobile
 * network drops after the server commits, retrying reuses the same key so the
 * backend can return the prior response instead of debiting the wallet twice.
 */
const withPendingIdempotencyKey = async <T>(scope: string, operation: (key: string) => Promise<T>): Promise<T> => {
  const storageKey = 'arena_pending_idempotency_' + scope;
  const makeKey = () => {
    const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
    return 'arena-' + scope + '-' + random;
  };
  let key = makeKey();
  let storageAvailable = false;
  try {
    if (typeof localStorage !== 'undefined') {
      key = localStorage.getItem(storageKey) || key;
      localStorage.setItem(storageKey, key);
      storageAvailable = true;
    }
  } catch {
    // Private browsing / WebView storage restrictions must not block wallet actions.
  }
  // Preserve a stored key on any failure; clear it only after a confirmed success.
  const result = await operation(key);
  if (storageAvailable) {
    try {
      if (localStorage.getItem(storageKey) === key) localStorage.removeItem(storageKey);
    } catch {
      // The server transaction already succeeded; a stale local key is harmless and idempotent.
    }
  }
  return result;
};
const get = async (path: string, key?: string) => { const r: any = await apiRequest(path); return key ? (r[key] ?? []) : r; };
const post = (path: string, p: any = {}) => apiRequest(path, { method: 'POST', body: data(p) });
const patch = (path: string, p: any = {}) => apiRequest(path, { method: 'PATCH', body: data(p) });
const put = (path: string, p: any = {}) => apiRequest(path, { method: 'PUT', body: data(p) });
const del = (path: string) => apiRequest(path, { method: 'DELETE' });

/**
 * Booking must carry a stable per-player/per-tournament idempotency key.
 * A retry after a network timeout then returns the original server result rather
 * than attempting a second wallet debit or creating a second registration.
 */
const bookTournament = async (p: any = {}) => {
  const tournamentId = id(p, 'tournamentId', 'tournament_id');
  const rawSlots = Array.isArray(p.slotNumbers ?? p.slot_numbers)
    ? (p.slotNumbers ?? p.slot_numbers)
    : [p.slotNumber ?? p.slot_number ?? 0];
  const slots = rawSlots.map((value: any) => Number(value)).filter((value: number) => Number.isInteger(value) && value > 0).sort((a: number, b: number) => a - b);
  const suppliedKey = p.idempotencyKey ?? p.idempotency_key;
  const operation = (key: string) => apiRequest('tournaments/' + tournamentId + '/book', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: data(p),
  });
  if (suppliedKey) {
    const key = String(suppliedKey);
    if (key.length < 8 || key.length > 100) throw new Error('Invalid booking reference. Please try again.');
    return operation(key);
  }
  const scope = 'tournament-' + stableRequestScope({
    tournamentId,
    slots,
    inGameNames: p.inGameNames ?? p.in_game_names ?? [],
    teamName: p.teamName ?? p.team_name ?? '',
  });
  return withPendingIdempotencyKey(scope, operation);
};
const site = () => get('site');
const adminSite = () => get('admin/site');
const adminOrPublic = async (key: string) => { try { const r: any = await adminSite(); return r[key] || []; } catch { const r: any = await site(); return r[key] || []; } };
const sendWalletTransfer = async (p: any = {}) => {
  const requestBody = {
    amount_paise: p.amount_paise ?? Math.round(Number(p.amount || 0) * 100),
    recipient_player_id: p.recipientPlayerId ?? p.recipient_player_id,
    recipient_username: p.recipientUsername ?? p.recipient_username,
    recipient_email: p.recipientEmail ?? p.recipient_email,
    referral_code: p.referralCode ?? p.referral_code,
    note: p.note,
  };
  const suppliedKey = p.idempotencyKey ?? p.idempotency_key ?? p.clientRef ?? p.client_ref;
  if (suppliedKey) return apiRequest('wallet/transfers', { method: 'POST', headers: { 'Idempotency-Key': String(suppliedKey) }, body: data(requestBody) });
  return withPendingIdempotencyKey('transfer', key => apiRequest('wallet/transfers', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: data(requestBody),
  }));
};
const storeProductPayload = (p: any = {}) => ({
  ...p,
  price_paise: p.price_paise ?? Math.round(Number(p.price || 0) * 100),
  original_price_paise: p.original_price_paise ?? (p.originalPrice == null && p.original_price == null ? null : Math.round(Number(p.originalPrice ?? p.original_price) * 100)),
  gallery_urls: p.gallery_urls ?? (Array.isArray(p.galleryUrls) ? JSON.stringify(p.galleryUrls) : p.galleryUrls),
});
const apiFlag = (value: any) => value === true || value === 1 || value === '1';
const mapPassDuration = (row: any) => {
  const months = Number(row.duration_months ?? 1);
  const key = row.duration_key || ({ 1: 'monthly', 3: '3_months', 6: '6_months', 12: 'yearly' } as Record<number, string>)[months] || 'monthly';
  return { ...row, duration_key: key, duration_months: months, price: Number(row.price_paise ?? 0) / 100, discount_percent: Number(row.discount_percent ?? 0), sort_order: Number(row.sort_order ?? 0), is_active: apiFlag(row.is_active) };
};
const mapPassPlan = (row: any) => ({
  ...row,
  tier_key: row.tier_key || 'normal',
  price: Number(row.price_paise ?? 0) / 100,
  discount_cap: Number(row.discount_cap_paise ?? 0) / 100,
  monthly_coupon_value: Number(row.monthly_coupon_value_paise ?? 0) / 100,
  daily_withdrawal_cap: Number(row.daily_withdrawal_cap_paise ?? 0) / 100,
  daily_withdrawal_request_cap: Number(row.daily_withdrawal_request_cap ?? 0),
  sunday_special_join_cap: Number(row.sunday_special_join_cap ?? 0),
  discounted_entries_per_month: Number(row.discounted_entries_per_month ?? 0),
  is_active: apiFlag(row.is_active),
  is_most_popular: apiFlag(row.is_most_popular),
  is_free_tier: apiFlag(row.is_free_tier),
  has_exclusive_tournaments: apiFlag(row.has_exclusive_tournaments),
  has_leaderboard: apiFlag(row.has_leaderboard),
  has_partner_deals: apiFlag(row.has_partner_deals),
  has_priority_notifications: apiFlag(row.has_priority_notifications),
  has_profile_customization: apiFlag(row.has_profile_customization),
  durations: (row.durations ?? []).map(mapPassDuration),
});
const mapTournament = (row: any) => ({
  ...row,
  status: ['registration_open', 'full'].includes(row.status) ? 'upcoming' : row.status,
  entry_fee: Number(row.entry_fee_paise ?? 0) / 100,
  prize_pool: Number(row.prize_pool_paise ?? 0) / 100,
  per_kill_amount: Number(row.per_kill_amount_paise ?? 0) / 100,
  max_participants: Number(row.max_participants ?? 0),
  registered_count: Number(row.registered_count ?? 0),
  entry_coins: Number(row.entry_coins ?? 0),
  is_featured: apiFlag(row.is_featured),
  is_igl: apiFlag(row.is_igl),
  is_sunday_special: apiFlag(row.is_sunday_special),
  arena_pass_eligible: apiFlag(row.arena_pass_eligible),
  arena_pass_early_access: apiFlag(row.arena_pass_early_access),
  category: row.category || (apiFlag(row.is_igl) ? 'igl' : apiFlag(row.is_sunday_special) ? 'sunday_special' : 'regular'),
  team_size_override: row.team_size_override == null ? null : Number(row.team_size_override),
});
const storeVariantPayload = (p: any = {}) => ({ ...p, price_paise: p.price_paise ?? Math.round(Number(p.price || 0) * 100) });

const uploadMediaImage = async (p: any = {}) => {
  const file = p.file ?? p.image ?? p.blob;
  if (!(file instanceof Blob)) throw new Error('Choose an image file first.');
  return uploadArenaMediaImage(file, typeof p.fileName === 'string' ? p.fileName : undefined);
};

const createWalletStoreOrder = async (p: any = {}) => {
  const addressId = Number(p.addressId ?? p.address_id ?? 0);
  const inputItems = Array.isArray(p.items) ? p.items : [];
  const items = inputItems.map((item: any) => ({
    product_id: Number(item.productId ?? item.product_id ?? 0),
    variant_id: Number(item.variantId ?? item.variant_id ?? 0) || null,
    quantity: Number(item.quantity ?? 0),
  }));
  if (!addressId || !items.length || items.some((item: any) => !item.product_id || !Number.isInteger(item.quantity) || item.quantity < 1)) {
    throw new Error('Select a shipping address and valid cart items.');
  }
  const suppliedKey = p.idempotencyKey ?? p.idempotency_key ?? p.clientRef ?? p.client_ref;
  const operation = (key: string) => apiRequest('store/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: data({ address_id: addressId, items }),
  });
  if (suppliedKey) return operation(String(suppliedKey));
  const scope = 'store-order-' + stableRequestScope({ addressId, items });
  return withPendingIdempotencyKey(scope, operation);
};

const purchaseCouponFromWallet = async (p: any = {}) => {
  const brandId = Number(p.brandId ?? p.brand_id ?? 0);
  const faceAmountPaise = Number(p.face_amount_paise ?? Math.round(Number(p.faceAmount ?? p.face_amount ?? p.amount ?? 0) * 100));
  const deliveryEmail = p.deliveryEmail ?? p.delivery_email ?? '';
  const payload = { brand_id: brandId, face_amount_paise: faceAmountPaise, delivery_email: deliveryEmail };
  const suppliedKey = p.idempotencyKey ?? p.idempotency_key;
  const operation = (key: string) => apiRequest('coupons/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: data({ ...payload, client_ref: key }),
  });
  if (suppliedKey) return operation(String(suppliedKey));
  const scope = 'coupon-' + stableRequestScope(payload);
  return withPendingIdempotencyKey(scope, operation);
};

const direct: Record<string, Handler> = {
  createStoreOrder: async p => createWalletStoreOrder(p),
  uploadCreatorFeedImage: async p => uploadMediaImage(p),
  uploadMediaPhoto: async p => uploadMediaImage(p),
  confirmAppVersion: async p => post('app-versions/' + id(p,'versionId','appVersionId','app_version_id') + '/confirm'),
  loadMyAppVersionConfirmation: async p => { const r: any = await get('app-versions/' + id(p,'versionId','appVersionId','app_version_id') + '/confirmation'); return r.confirmation ? [r.confirmation] : []; },
  loadMyProfile: async () => { const r: any = await get('profile/me'); return r.profile ? [{ ...r.profile, status: r.profile.account_status }] : []; },
  loadLeaderboardUnlockStatus: async () => { const r: any = await get('profile/leaderboard-unlock'); return [r.status]; },
  createMyProfile: async () => { const r: any = await get('profile/me'); return r.profile ? [r.profile] : []; },
  updateMyProfile: async p => patch('profile/me', p),
  loadGames: async () => get('games', 'games'),
  loadAllGames: async () => get('admin/games', 'games'),
  loadGameModes: async p => get('games/' + id(p, 'gameId', 'game_id') + '/modes', 'modes'),
  loadActiveFreeRegistration: async p => { const r: any = await get('tournaments/active-free-registration?exclude_tournament_id=' + encodeURIComponent(String(p.excludeTournamentId ?? p.exclude_tournament_id ?? 0))); return r.registration ? [r.registration] : []; },
  loadTournaments: async p => {
    const query = new URLSearchParams();
    if (p?.gameId) query.set('game_id', String(p.gameId));
    if (p?.modeId) query.set('mode_id', String(p.modeId));
    if (p?.status && p.status !== 'all') query.set('status', String(p.status));
    const suffix = query.toString();
    return (await get('tournaments' + (suffix ? '?' + suffix : ''), 'tournaments')).map(mapTournament);
  },
  loadTournamentById: async p => { const r: any = await get('tournaments/' + id(p, 'id', 'tournamentId')); return r.tournament ? [mapTournament(r.tournament)] : []; },
  loadTournamentTierEligibility: async p => get('admin/tournaments/' + id(p,'tournamentId','tournament_id') + '/tier-eligibility','tiers'),
  setTournamentTierEligibility: async p => put('admin/tournaments/' + id(p,'tournamentId','tournament_id') + '/tier-eligibility',{tiers:p.tiers || []}),
  createTournament: async p => post('admin/tournaments', tournamentPayload(p)),
  updateTournament: async p => p.status === 'cancelled' ? post('admin/tournaments/' + id(p, 'id', 'tournamentId') + '/cancel') : patch('admin/tournaments/' + id(p, 'id', 'tournamentId'), tournamentPayload(p)),
  loadMatchesByTournament: async p => get('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/matches', 'matches'),
  createMatch: async p => post('admin/tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/matches', p),
  deleteMatch: async p => del('admin/matches/' + id(p,'id','matchId')),
  uploadMatchResults: async p => post('admin/matches/' + id(p, 'matchId', 'match_id', 'id') + '/result', p),
  updateMatchResult: async p => post('admin/matches/' + id(p, 'matchId', 'match_id', 'id') + '/result', p),
  confirmPaidSlotBooking: async p => bookTournament(p),
  confirmFreeSlotBooking: async p => bookTournament(p),
  lockSlots: async p => post('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/hold-slots', { slot_numbers: p.slotNumbers || p.slot_numbers }),
  releaseSlotLocks: async p => del('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/hold-slots'),
  loadTournamentSlots: async p => { const r: any = await get('tournaments/' + id(p, 'tournamentId', 'tournament_id')); return [...(r.slots || []).map((x: any) => ({ ...x, slot_status: 'booked' })), ...(r.reserved_slots || []).map((x: any) => ({ ...x, slot_status: 'reserved' })), ...(r.locked_slots || []).map((x: any) => ({ ...x, slot_status: 'locked' }))]; },
  loadMyRegistration: async p => { const r: any = await get('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/my-registration'); return r.registration ? [r.registration] : []; },
  checkInTournament: async p => post('tournaments/' + id(p, 'tournamentId', 'id') + '/check-in'),
  loadRegistrationsByTournament: async p => get('tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/registrations', 'registrations'),
  reserveAllSlots: async p => post('admin/tournaments/' + id(p, 'tournamentId', 'tournament_id') + '/reserve-all', p),
  deleteTournament: async p => del('admin/tournaments/' + id(p, 'id', 'tournamentId')),
  adminFreeSlot: async p => del('admin/tournaments/' + id(p,'tournamentId','tournament_id') + '/slots/' + id(p,'slotNumber','slot_number')),
  reserveSlot: async p => post('admin/tournaments/' + id(p,'tournamentId','tournament_id') + '/reserve-all', { slot_numbers: [id(p,'slotNumber','slot_number')], team_index: p.teamIndex ?? p.team_index, team_slot: p.teamSlot ?? p.team_slot, reason: p.reason || 'Admin reserved' }),
  loadMatchResults: async p => get('matches/' + id(p, 'matchId', 'match_id') + '/results', 'results'),
  loadNotificationsByPlayer: async () => get('notifications', 'notifications'),
  markAllNotificationsRead: async () => patch('notifications/read-all'),
  markNotificationRead: async p => patch('notifications/' + id(p, 'id', 'notificationId') + '/read'),
  loadMyReferralInfo: async () => { const r: any = await get('profile/referrals'); return [r]; },
  loadReferralLeaderboard: async () => get('referrals/leaderboard','players'),
  loadLeaderboardAllTime: async () => get('leaderboard/prizes?scope=all-time','players'),
  loadLeaderboardToday: async () => get('leaderboard/prizes?scope=today','players'),
  loadMembershipLeaderboard: async () => get('leaderboard/prizes?scope=members','players'),
  loadMyRank: async () => { const r: any = await get('leaderboard/prizes/me'); return r.rank == null ? [] : [{ rank: r.rank }]; },
  loadAllArenaPassPlans: async () => (await get('admin/arena-pass/plans', 'plans')).map(mapPassPlan),
  loadArenaPassPlan: async () => (await get('arena-pass/plans', 'plans')).map(mapPassPlan),
  loadMyArenaPassSubscription: async () => { const r: any = await get('arena-pass/status'); return r.subscription ? [r.subscription] : []; },
  loadMyPassCoupons: async () => get('arena-pass/coupons', 'coupons'),
  claimArenaPassMilestoneReward: async () => post('arena-pass/milestones/claim'),
  subscribeArenaPass: async p => { const payload = { ...p, duration_months: p.durationMonths ?? p.duration_months ?? ({ monthly: 1, '3_months': 3, '6_months': 6, yearly: 12 } as Record<string, number>)[String(p.durationKey ?? p.duration_key ?? 'monthly')] ?? 1 }; const suppliedKey = p.idempotencyKey ?? p.idempotency_key; if (suppliedKey) return apiRequest('arena-pass/subscribe', { method: 'POST', headers: { 'Idempotency-Key': String(suppliedKey) }, body: data(payload) }); return withPendingIdempotencyKey('arena-pass-subscribe', key => apiRequest('arena-pass/subscribe', { method: 'POST', headers: { 'Idempotency-Key': key }, body: data(payload) })); },
  cancelArenaPassSubscription: async () => post('arena-pass/cancel'),
  loadStoreCategories: async (_p, c) => c?.isAdmin || c?.staffPermissions?.includes('game') ? get('admin/store/categories', 'categories') : get('store/products', 'categories'),
  loadStoreProducts: async () => get('store/products', 'products'),
  loadStoreProductById: async p => { const r: any = await get('store/products/' + id(p, 'id', 'productId')); return r.product ? [r.product] : []; },
  loadStoreProductVariants: async p => get('store/products/' + id(p, 'productId', 'product_id', 'id') + '/variants', 'variants'),
  loadStoreOrderById: async p => { const r: any = await get('store/orders/' + id(p, 'id', 'orderId')); return r.order ? [r.order] : []; },
  loadMyWishlist: async () => get('store/wishlist', 'items'),
  loadMyWishlistProductIds: async () => (await get('store/wishlist', 'items')).map((x: any) => Number(x.product_id)),
  addToWishlist: async p => post('store/wishlist/' + id(p, 'productId', 'product_id')),
  removeFromWishlist: async p => del('store/wishlist/' + id(p, 'productId', 'product_id')),
  loadMyAddresses: async () => get('store/addresses', 'addresses'),
  createAddress: async p => post('store/addresses', p),
  updateAddress: async p => post('store/addresses', p),
  deleteAddress: async p => del('store/addresses/' + id(p, 'id', 'addressId')),
  setDefaultAddress: async p => post('store/addresses', { ...p, is_default: true }),
  loadMyStoreOrders: async () => get('store/orders', 'orders'),
  loadAllStoreOrders: async () => get('admin/store/orders', 'orders'),
  updateStoreOrderStatus: async p => patch('admin/store/orders/' + id(p, 'id', 'orderId'), p),
  loadCouponBrands: async (_p, c) => c?.isAdmin || c?.staffPermissions?.includes('wallet_approvals') ? get('admin/coupons/brands', 'brands') : get('coupons/brands', 'brands'),
  loadMyCouponOrders: async () => get('coupons/orders', 'orders'),
  purchaseCouponWithWallet: async p => purchaseCouponFromWallet(p),
  createCouponBrand: async p => post('admin/coupons/brands', p),
  updateCouponBrand: async p => put('admin/coupons/brands/' + id(p, 'id'), p),
  deleteCouponBrand: async p => del('admin/coupons/brands/' + id(p, 'id')),
  setCouponBrandActive: async p => patch('admin/coupons/brands/' + id(p, 'id') + '/active', { is_active: p.isActive ?? p.is_active }),
  setCouponBrandStock: async p => patch('admin/coupons/brands/' + id(p, 'id') + '/stock', { in_stock: p.inStock ?? p.in_stock }),
  loadAllCouponOrders: async () => get('admin/coupons/orders', 'orders'),
  fulfillCouponOrder: async p => post('admin/coupons/orders/' + id(p, 'id', 'orderId') + '/fulfill', p),
  markCouponOrderFailed: async p => post('admin/coupons/orders/' + id(p, 'id', 'orderId') + '/reject', p),
  loadCommunityPosts: async () => get('community/posts', 'posts'),
  createCommunityPost: async p => post('community/posts', p),
  createCreatorFeedPost: async p => post('creator-feed/posts', p),
  loadCreatorFeedPosts: async () => get('creator-feed/posts', 'posts'),
  loadAllCreatorFeedPostsAdmin: async p => get('admin/creator-feed/posts' + (p?.status ? '?status=' + encodeURIComponent(String(p.status)) : ''), 'posts'),
  removeCreatorFeedPost: async p => patch('admin/creator-feed/posts/' + id(p, 'postId', 'id'), { status: 'removed', reason: p.reason }),
  loadCreatorUploadEligibility: async () => { const r: any = await get('partner-program/upload-eligibility'); return [r]; },
  loadMyAffiliateVideos: async () => get('affiliate/videos', 'videos'),
  submitAffiliateVideo: async p => post('affiliate/videos', p),
  loadAllAffiliateVideos: async () => get('admin/affiliate/videos', 'videos'),
  reviewAffiliateVideo: async p => patch('admin/affiliate/videos/' + id(p, 'id'), { status: p.status, review_note: p.reviewNote ?? p.review_note }),
  syncAffiliateViews: async () => post('admin/affiliate/sync'),
  loadYoutubeKeyStatus: async () => { const r: any = await get('admin/affiliate/youtube-key-status'); return [r]; },
  updateCommunityPost: async p => put('admin/community/posts/' + id(p, 'id'), { ...p, image_url: p.imageUrl ?? p.image_url, is_pinned: p.isPinned ?? p.is_pinned }),
  deleteCommunityPost: async p => del('admin/community/posts/' + id(p, 'id')),
  loadGiveaways: async () => get('community/giveaways', 'giveaways'),
  enterGiveaway: async p => post('community/giveaways/' + id(p, 'giveawayId', 'giveaway_id', 'id') + '/enter'),
  loadMyConversation: async () => { const r: any = await get('support/messages'); return r.conversation ? [r.conversation] : []; },
  loadConversationById: async p => { const r: any = await get('admin/support/conversations/' + id(p, 'id', 'conversationId')); return r.conversation ? [{ ...r.conversation, messages: r.messages || [] }] : []; },
  markConversationReadByAdmin: async p => patch('admin/support/conversations/' + id(p, 'conversationId', 'id') + '/read'),
  markConversationReadByPlayer: async p => patch('support/conversations/' + id(p, 'conversationId', 'id') + '/read'),
  assignConversationAdmin: async p => patch('admin/support/conversations/' + id(p, 'conversationId', 'id') + '/assign', { admin_email: p.adminEmail ?? p.admin_email }),
  resolveConversation: async p => patch('admin/support/conversations/' + id(p, 'conversationId', 'id') + '/resolve'),
  escalateConversation: async p => post('support/conversations/' + id(p, 'conversationId', 'id') + '/escalate'),
  reopenConversationToBot: async p => post('support/conversations/' + id(p, 'conversationId', 'id') + '/reopen'),
  loadMessagesByConversation: async () => get('support/messages', 'messages'),
  sendPlayerMessage: async p => post('support/messages', { body: p.body || p.message }),
  createMyConversation: async p => post('support/messages', { body: p.message || p.body || 'Hello, I need support.' }),
  deleteOldResolvedConversations: async () => del('admin/support/resolved-conversations'),
  loadEconomySettings: async () => { const r: any = await get('admin/economy-settings'); return r.settings ? [r.settings] : []; },
  loadWalletBalance: async () => { const r: any = await get('wallet/summary'); return [{ balance: r.balance_paise / 100, deposit_balance: r.deposit_paise / 100, winnings_balance: r.winnings_paise / 100, bonus_balance: r.bonus_paise / 100, spendable_balance: (r.deposit_paise + r.winnings_paise) / 100, withdrawable: r.winnings_paise / 100, live_money_enabled: r.live_money_enabled === true }]; },
  loadMyWalletTransfers: async () => get('wallet/transfers', 'transfers'),
  completeDueTransfers: async () => post('wallet/transfers/complete-due'),
  cancelTransferRequest: async p => del('wallet/transfers/' + id(p, 'transferId', 'transactionId', 'id')),
  createTransferRequest: async p => sendWalletTransfer(p),
  findTransferRecipient: async p => get('wallet/transfers/recipients?username=' + encodeURIComponent(String(p?.username || '')), 'players'),
  createWalletTransfer: async p => sendWalletTransfer(p),
  loadDailyQuest: async () => { const r: any = await get('rewards/daily'); const q = r.quest ?? {}; return [{ ...r, ...q, checked_in: apiFlag(q.checked_in), checkin_streak: Number(q.checkin_streak ?? r.current_streak ?? 0), claimed: apiFlag(q.claimed ?? r.claimed), claim_pending: apiFlag(q.claim_pending), join_count: Number(q.join_count ?? r.join_count ?? 0), win_count: Number(q.win_count ?? r.win_count ?? 0), kill_count: Number(q.kill_count ?? r.kill_count ?? 0), coin_balance: Number(q.coin_balance ?? r.coin_balance ?? 0), reward_coins: Number(q.reward_coins ?? r.reward_coins ?? 10) }]; },
  claimDailyCheckIn: async () => { const r: any = await post('rewards/daily/claim'); return { ...r, coinsAwarded: r.reward_coins, alreadyCheckedIn: Boolean(r.already_checked_in) }; },
  claimDailyQuestReward: async () => post('rewards/quest/claim'),
  loadDailyQuestHistory: async () => get('rewards/daily/history', 'history'),
  loadWithdrawalEligibility: async () => { const r: any = await get('wallet/withdrawal-eligibility'); return [{ tier_key: r.tier_key, tier_name: r.tier_name, daily_amount_cap: r.daily_amount_cap_paise / 100, daily_request_cap: r.daily_request_cap, daily_used: r.daily_used_requests, daily_amount_used: r.daily_amount_used_paise / 100, daily_remaining_requests: r.daily_remaining_requests, daily_remaining_amount: r.daily_remaining_amount_paise / 100, can_withdraw: r.can_withdraw }]; },
  loadWalletDailyActivity: async () => { const tx: any[] = await get('wallet/transactions', 'transactions'); const days = Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));return d;}); return days.map(d=>({day:d.toISOString().slice(0,10),total_amount:tx.filter(t=>new Date(String(t.created_at).replace(' ','T')+'Z').toDateString()===d.toDateString()).reduce((sum,t)=>sum+(Number(t.amount_paise)||0)/100,0)})); },
  createWalletRequest: async p => {
    const payload = { amount_paise: p.amount_paise ?? Math.round(Number(p.amount || 0) * 100), payout_method: p.payoutMethod || p.payout_method || 'upi', upi_id: p.upiId || p.upi_id || null, name: p.name, email: p.gmail || p.email };
    const suppliedKey = p.idempotencyKey ?? p.idempotency_key ?? p.clientRef ?? p.client_ref;
    if (suppliedKey) return apiRequest('wallet/withdrawals', { method: 'POST', headers: { 'Idempotency-Key': String(suppliedKey) }, body: JSON.stringify(payload) });
    return withPendingIdempotencyKey('withdrawal', key => apiRequest('wallet/withdrawals', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(payload) }));
  },
  cancelWithdrawalRequest: async p => del('wallet/withdrawals/' + id(p,'transactionId','id')),
  createDepositRequest: async p => { const amount_paise=p.amount_paise??Math.round(Number(p.amount||0)*100); if(p.isManualUpi) return post('wallet/deposits',{amount_paise,payer_upi_id:p.payerUpiId||p.payer_upi_id,utr_number:p.utrNumber||p.utr_number,proof_url:p.proofUrl||p.proof_url}); return post('wallet/deposits/zapupi',{amount_paise}); },
  reviewDepositRequest: async p => post('admin/wallet/deposits/' + id(p,'id') + '/review', p),
  reviewWalletRequest: async p => post('admin/wallet/withdrawals/' + id(p,'id') + '/review', p),
  loadAllWalletRequests: async p => get('admin/wallet/requests' + (p?.status ? '?status='+encodeURIComponent(p.status) : ''), 'requests'),
  loadMonthlyDepositReport: async p => get('admin/reports/deposits?month=' + encodeURIComponent(String(p.monthStart || p.month || '').slice(0, 7)), 'report'),
  loadMonthlyDepositReportSummary: async p => { const r: any = await get('admin/reports/deposits/summary?month=' + encodeURIComponent(String(p.monthStart || p.month || '').slice(0, 7))); return [r.summary]; },
  loadMonthlyDepositReportExport: async p => get('admin/reports/deposits/export?month=' + encodeURIComponent(String(p.monthStart || p.month || '').slice(0, 7)), 'rows'),
  recordCashDeposit: async p => {
    const payload = { player_email: String(p.playerEmail ?? p.player_email ?? '').trim().toLowerCase(), user_id: p.userId ?? p.user_id, amount_paise: p.amount_paise ?? Math.round(Number(p.amount || 0) * 100), note: p.note || 'Manual cash deposit recorded after receipt', receipt_reference: p.reference ?? p.receiptReference ?? p.receipt_reference };
    const suppliedKey = p.idempotencyKey ?? p.idempotency_key ?? p.clientRef ?? p.client_ref;
    if (suppliedKey) return apiRequest('admin/wallet/cash-deposits', { method: 'POST', headers: { 'Idempotency-Key': String(suppliedKey) }, body: data(payload) });
    return withPendingIdempotencyKey('cash-deposit', key => apiRequest('admin/wallet/cash-deposits', { method: 'POST', headers: { 'Idempotency-Key': key }, body: data(payload) }));
  },
  loadPendingDeposits: async p => (await get('admin/wallet/deposits' + (p?.status ? '?status='+encodeURIComponent(p.status) : ''), 'deposits')).map((row: any) => ({ ...row, amount: Number(row.amount_paise || 0) / 100, user_email: row.email, deposit_method: row.method, upi_id: row.payer_upi_id })),
  loadAllPaymentGatewaySettings: async () => get('admin/wallet/payment-settings','settings'),
  createPaymentGatewaySetting: async p => post('admin/wallet/payment-settings',p),
  updatePaymentGatewaySetting: async p => post('admin/wallet/payment-settings',p),
  setPaymentGatewaySettingActive: async p => patch('admin/wallet/payment-settings/' + id(p,'id') + '/active',{is_active:p.isActive}),
  setPaymentGatewaySettingPrimary: async p => patch('admin/wallet/payment-settings/' + id(p,'id') + '/primary'),
  loadAllUpiSettings: async () => get('admin/wallet/upi-settings','settings'),
  createUpiSetting: async p => post('admin/wallet/upi-settings',p),
  deletePaymentGatewaySetting: async p => del('admin/wallet/payment-settings/' + id(p, 'id')),
  setPaymentGatewaySettingPrimaryPayout: async p => post('admin/wallet/payment-settings/' + id(p, 'id') + '/primary-payout'),
  setUpiSettingActive: async p => patch('admin/wallet/upi-settings/' + id(p, 'id') + '/active', { is_active: p.isActive ?? p.is_active }),
  setUpiSettingPrimary: async p => post('admin/wallet/upi-settings/' + id(p, 'id') + '/primary'),
  reorderUpiSetting: async p => patch('admin/wallet/upi-settings/' + id(p, 'id') + '/order', { sort_order: p.sortOrder ?? p.sort_order }),
  loadUpiRotationSetting: async () => { const r: any = await get('admin/wallet/upi-rotation'); return [r.setting]; },
  updateUpiRotationSetting: async p => patch('admin/wallet/upi-rotation/' + id(p, 'id'), { rotate_usage: p.rotateUsage ?? p.rotate_usage }),
  updateUpiSetting: async p => put('admin/wallet/upi-settings/' + id(p,'id'),p),
  loadDepositModeSetting: async () => { const r: any = await get('admin/wallet/deposit-mode'); const config=r.setting?.config ? JSON.parse(r.setting.config) : {}; return [{id:'deposit_mode',deposit_mode:config.mode||'disabled',is_enabled:Boolean(r.setting?.is_enabled)}]; },
  updateDepositModeSetting: async p => put('admin/wallet/deposit-mode',p),
  loadPaymentGatewayRotationSetting: async () => { const rows: any[] = await get('admin/wallet/gateway-rotation','settings'); return [{ rotate_usage: rows.some(r=>Boolean(r.is_enabled)), settings: rows }]; },
  updatePaymentGatewayRotationSetting: async p => { const gateways: any[] = await get('admin/wallet/payment-settings','settings'); for(const g of gateways) await put('admin/wallet/gateway-rotation',{gateway_id:g.id,priority:g.is_primary?0:10,weight:1,is_enabled:Boolean(p.rotateUsage)}); return {success:true}; },
  loadPayoutGatewayRotationSetting: async () => { const rows: any[] = await get('admin/wallet/payout-gateway-rotation','settings'); return [{ rotate_usage: rows.some(r=>Boolean(r.is_enabled)), settings: rows }]; },
  updatePayoutGatewayRotationSetting: async p => { const gateways: any[] = await get('admin/wallet/payment-settings','settings'); for(const g of gateways) await put('admin/wallet/payout-gateway-rotation',{gateway_id:g.id,priority:g.is_primary?0:10,is_enabled:Boolean(p.rotateUsage)}); return {success:true}; },
  reserveDepositUpi: async () => { const rows: any[] = await get('wallet/payment-methods','upi_methods'); const item=rows.find(r=>r.is_primary)||rows[0]; return item?[item]:[]; },
  reserveDepositGateway: async () => { const rows: any[] = await get('wallet/payment-methods','methods'); const item=rows.find(r=>r.is_primary)||rows[0]; return item?[item]:[]; },
  loadWalletByPlayer: async () => (await get('wallet/transactions', 'transactions')).map((row: any) => ({ ...row, amount: Math.abs(Number(row.amount_paise) || 0) / 100, status: row.status || 'approved' })),
  loadMyPartnerProgramApplication: async () => { const r: any = await get('partner-program/status'); return r.application ? [r.application] : []; },
  submitPartnerProgramApplication: async p => post('partner-program/apply', p),
  loadPartnerProgramVideos: async () => get('partner-program/videos', 'videos'),
  loadPartnerProgramVideo: async p => { const r: any = await get('partner-program/videos/' + id(p, 'id', 'videoId')); return r.video ? [r.video] : []; },
  loadPartnerProgramVideoComments: async p => get('partner-program/videos/' + id(p, 'videoId', 'id') + '/comments?limit=' + encodeURIComponent(String(p.limit || 50)) + '&offset=' + encodeURIComponent(String(p.offset || 0)), 'comments'),
  uploadPartnerProgramVideo: async p => post('partner-program/videos', p),
  createPartnerProgramVideo: async p => post('partner-program/videos', p),
  addPartnerProgramVideoComment: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/comments', p),
  togglePartnerProgramVideoLike: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/like'),
  recordPartnerProgramVideoView: async p => post('partner-program/videos/' + id(p, 'videoId', 'video_id') + '/view'),
  loadContentBlocks: async () => get('admin/site/content-blocks','blocks'),
  updateContentBlock: async p => put('admin/site/content-blocks/' + encodeURIComponent(String(p.blockKey ?? p.block_key)),{title:p.title,subtitle:p.subtitle,image_url:p.imageUrl ?? p.image_url,link_url:p.linkUrl ?? p.link_url,is_active:p.isActive ?? p.is_active,sort_order:p.sortOrder ?? p.sort_order}),
  loadActivePlatformTerms: async () => { const r: any = await get('platform/terms'); return r.terms ? [r.terms] : []; },
  loadAllPlatformTerms: async () => get('admin/site/platform-terms','terms'),
  publishPlatformTerms: async p => post('admin/site/platform-terms',{content:p.content}),
  loadSiteSettings: async () => { const r: any = await site(); return r.site ? [r.site] : []; },
  saveSiteSettings: async p => patch('admin/site/settings', p),
  saveContactInfo: async p => patch('admin/site/contact', { support_email: p.supportEmail ?? p.support_email, support_phone: p.supportPhone ?? p.support_phone, address_line: p.addressLine ?? p.address_line }),
  loadSiteFaqItems: async () => get('site').then((r: any) => r.faqs || []),
  loadActiveFaqItems: async () => get('site').then((r: any) => r.faqs || []),
  loadAllFaqItems: async () => adminSite().then((r: any) => r.faqs || []),
  createFaqItem: async p => post('admin/site/lists/faq-items',p),
  updateFaqItem: async p => put('admin/site/lists/faq-items/' + id(p,'id'),p),
  deleteFaqItem: async p => del('admin/site/lists/faq-items/' + id(p,'id')),
  insertSiteFaqItem: async p => post('admin/site/lists/faq-items',p),
  updateSiteFaqItem: async p => put('admin/site/lists/faq-items/' + id(p,'id'),p),
  deleteSiteFaqItem: async p => del('admin/site/lists/faq-items/' + id(p,'id')),
  insertSiteGame: async p => post('admin/site/lists/games',p),
  updateSiteGame: async p => put('admin/site/lists/games/' + id(p,'id'),p),
  deleteSiteGame: async p => del('admin/site/lists/games/' + id(p,'id')),
  insertSocialLink: async p => post('admin/site/lists/social-links',p),
  updateSocialLink: async p => put('admin/site/lists/social-links/' + id(p,'id'),p),
  deleteSocialLink: async p => del('admin/site/lists/social-links/' + id(p,'id')),
  insertStatTile: async p => post('admin/site/lists/stat-tiles',p),
  updateStatTile: async p => put('admin/site/lists/stat-tiles/' + id(p,'id'),p),
  deleteStatTile: async p => del('admin/site/lists/stat-tiles/' + id(p,'id')),
  insertTrustBadge: async p => post('admin/site/lists/trust-badges',p),
  updateTrustBadge: async p => put('admin/site/lists/trust-badges/' + id(p,'id'),p),
  deleteTrustBadge: async p => del('admin/site/lists/trust-badges/' + id(p,'id')),
  insertTournamentCategory: async p => post('admin/site/lists/tournament-categories',p),
  updateTournamentCategory: async p => put('admin/site/lists/tournament-categories/' + id(p,'id'),p),
  deleteTournamentCategory: async p => del('admin/site/lists/tournament-categories/' + id(p,'id')),
  insertPartnerBenefit: async p => post('admin/site/lists/partner-benefits',p),
  updatePartnerBenefit: async p => put('admin/site/lists/partner-benefits/' + id(p,'id'),p),
  deletePartnerBenefit: async p => del('admin/site/lists/partner-benefits/' + id(p,'id')),
  insertRecommendedFeature: async p => post('admin/site/lists/recommended-features',{...p,title:p.title||p.label}),
  updateRecommendedFeature: async p => put('admin/site/lists/recommended-features/' + id(p,'id'),{...p,title:p.title||p.label}),
  deleteRecommendedFeature: async p => del('admin/site/lists/recommended-features/' + id(p,'id')),
  insertOtherPlatformsDrawback: async p => post('admin/site/lists/other-platforms-drawbacks',{...p,title:p.title||p.label}),
  updateOtherPlatformsDrawback: async p => put('admin/site/lists/other-platforms-drawbacks/' + id(p,'id'),{...p,title:p.title||p.label}),
  deleteOtherPlatformsDrawback: async p => del('admin/site/lists/other-platforms-drawbacks/' + id(p,'id')),
  loadAllSocialMediaAccounts: async () => adminSite().then((r: any) => r.social_accounts || []),
  loadActiveSocialMediaAccounts: async () => get('site').then((r: any) => r.social_accounts || []),
  createSocialMediaAccount: async p => post('admin/site/social-accounts',p),
  updateSocialMediaAccount: async p => put('admin/site/social-accounts/' + id(p,'id'),p),
  deleteSocialMediaAccount: async p => del('admin/site/social-accounts/' + id(p,'id')),
  setSocialMediaAccountActive: async p => put('admin/site/social-accounts/' + id(p,'id'),p),
  reorderSocialMediaAccount: async p => put('admin/site/social-accounts/' + id(p,'id'),p),
  loadAppVersions: async () => adminSite().then((r: any) => r.versions || []),
  createAppVersion: async p => post('admin/site/app-versions',p),
  loadContactInfo: async () => { try { const r: any = await adminSite(); return r.contact ? [r.contact] : []; } catch { const r: any = await site(); return r.contact ? [r.contact] : []; } },
  loadSiteGames: async () => adminOrPublic('games'),
  loadSocialLinks: async () => adminOrPublic('social_links'),
  loadStatTiles: async () => adminOrPublic('stat_tiles'),
  loadTrustBadges: async () => adminOrPublic('trust_badges'),
  loadTournamentCategories: async () => adminOrPublic('tournament_categories'),
  loadFeaturedTournament: async () => { try { const r: any = await adminSite(); return r.featured_tournament || []; } catch { const r: any = await site(); return r.featured_tournament ? [r.featured_tournament] : []; } },
  saveFeaturedTournament: async p => patch('admin/site/featured-tournament', p),
  loadPartnerProgram: async () => adminOrPublic('partner_program'),
  savePartnerProgram: async p => patch('admin/site/partner-program', p),
  loadPartnerBenefits: async () => adminOrPublic('partner_benefits'),
  loadRecommendedFeatures: async () => adminOrPublic('recommended_features'),
  loadOtherPlatformsDrawbacks: async () => adminOrPublic('other_platforms_drawbacks'),
  loadLatestAppVersion: async () => { try { const r: any = await adminSite(); return (r.versions || []).filter((v: any) => v.platform==='android' && v.is_active).slice(0,1); } catch { const r: any = await site(); return r.latest_android ? [r.latest_android] : []; } },
  loadActivePartners: async () => get('site').then((r: any) => r.partners || []),
  loadAllPlayers: async p => {
    const query = new URLSearchParams({
      search: String(p?.search ?? ''),
      limit: String(p?.limit ?? 15),
      offset: String(p?.offset ?? 0),
    });
    const response: any = await get('admin/players?' + query.toString());
    const rows = (response.players || []).map((row: any) => ({
      ...row,
      id: Number(row.id ?? row.user_id),
      user_email: row.user_email || row.email || '',
    }));
    Object.assign(rows, { total_count: Number(response.total_count ?? 0) });
    return rows;
  },
  searchPlayersForBonus: async p => get('admin/players/search?q=' + encodeURIComponent(String(p.search || '')), 'players'),
  loadAnalyticsOverview: async () => { const r: any = await get('admin/analytics/overview'); return [r.overview]; },
  closeReferralMonth: async p => post('admin/referrals/close-month', { month: p.month }),
  grantBonus: async p => apiRequest('admin/players/' + id(p, 'playerId', 'player_id') + '/bonus', { method: 'POST', headers: { 'Idempotency-Key': String(p.idempotencyKey || p.idempotency_key || ('bonus-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8))) }, body: data({ amount_paise: p.amount_paise ?? Math.round(Number(p.amount || 0) * 100), note: p.note }) }),
  updatePlayerStatus: async p => patch('admin/players/' + id(p, 'userId', 'user_id', 'id') + '/status', p),
  loadAllConversations: async () => get('admin/community/support', 'conversations'),
  loadAllPartnerProgramVideosAdmin: async () => get('admin/partner-program/videos', 'videos'),
  loadPartnerProgramApplications: async () => get('admin/partner-program/applications', 'applications'),
  reviewPartnerProgramApplication: async p => post('admin/partner-program/applications/' + id(p, 'id', 'applicationId') + '/review', p),
  loadAllStoreProducts: async () => get('admin/store/products', 'products'),
  createStoreCategory: async p => post('admin/store/categories', p),
  updateStoreCategory: async p => put('admin/store/categories/' + id(p, 'id'), p),
  deleteStoreCategory: async p => del('admin/store/categories/' + id(p, 'id')),
  createStoreProduct: async p => post('admin/store/products', storeProductPayload(p)),
  updateStoreProduct: async p => put('admin/store/products/' + id(p, 'id'), storeProductPayload(p)),
  deleteStoreProduct: async p => del('admin/store/products/' + id(p, 'id')),
  createStoreProductVariant: async p => post('admin/store/products/' + id(p, 'productId', 'product_id') + '/variants', storeVariantPayload(p)),
  updateStoreProductVariant: async p => put('admin/store/products/' + id(p, 'productId', 'product_id') + '/variants/' + id(p, 'id'), storeVariantPayload(p)),
  deleteStoreProductVariant: async p => del('admin/store/variants/' + id(p, 'id')),
  setStoreProductStock: async p => patch('admin/store/products/' + id(p, 'id') + '/stock', { stock_quantity: p.stockQuantity ?? p.stock_quantity }),
  loadAllArenaPassPerks: async () => get('admin/arena-pass/perks','perks'),
  loadAllArenaPassPartnerDeals: async () => get('admin/arena-pass/deals','deals'),
  loadAllArenaPassSubscribers: async () => get('admin/arena-pass/subscribers','subscriptions'),
  loadArenaPassCouponAudit: async () => get('admin/arena-pass/coupon-audit','coupons'),
  createArenaPassPerk: async p => post('admin/arena-pass/perks',p),
  updateArenaPassPerk: async p => put('admin/arena-pass/perks/' + id(p,'id'),p),
  deleteArenaPassPerk: async p => del('admin/arena-pass/perks/' + id(p,'id')),
  createArenaPassPartnerDeal: async p => post('admin/arena-pass/deals',p),
  updateArenaPassPartnerDeal: async p => put('admin/arena-pass/deals/' + id(p,'id'),p),
  deleteArenaPassPartnerDeal: async p => del('admin/arena-pass/deals/' + id(p,'id')),
  loadTournamentSchedules: async () => get('admin/tournament-schedules', 'schedules'),
  saveTournamentSchedule: async p => p?.id ? put('admin/tournament-schedules/' + id(p, 'id'), p) : post('admin/tournament-schedules', p),
  deleteTournamentSchedule: async p => del('admin/tournament-schedules/' + id(p, 'id', 'scheduleId')),
  generateScheduledTournaments: async p => post('admin/tournament-schedules/' + id(p, 'scheduleId', 'schedule_id') + '/generate', p),
  generateDailyRuns: async p => post('admin/tournament-schedules/generate', p),
  loadAllGameModes: async p => { const r: any = await get('admin/games', 'games'); return (r.find((g: any) => Number(g.id) === id(p, 'gameId', 'game_id'))?.modes || []); },
  // Explicit PHP API mappings for legacy admin and community actions.
  castPollVote: async p => post('community/polls/' + id(p, 'pollId', 'poll_id') + '/vote', { option_id: id(p, 'optionId', 'option_id') }),
  createGame: async p => post('admin/games', p),
  updateGame: async p => put('admin/games/' + id(p, 'id'), p),
  deleteGame: async p => del('admin/games/' + id(p, 'id')),
  createGameMode: async p => post('admin/games/' + id(p, 'gameId', 'game_id') + '/modes', p),
  updateGameMode: async p => put('admin/games/' + id(p, 'gameId', 'game_id') + '/modes/' + id(p, 'id'), p),
  deleteGameMode: async p => del('admin/games/' + id(p, 'gameId', 'game_id') + '/modes/' + id(p, 'id')),
  createGiveaway: async p => post('admin/community/giveaways', p),
  loadGiveawayEntries: async p => get('admin/community/giveaways/' + id(p, 'giveawayId', 'id') + '/entries', 'entries'),
  updateGiveaway: async p => put('admin/community/giveaways/' + id(p, 'id'), p),
  deleteGiveaway: async p => del('admin/community/giveaways/' + id(p, 'id')),
  selectGiveawayWinner: async p => post('admin/community/giveaways/' + id(p, 'id') + '/winner', { winner_player_id: p.winnerPlayerId ?? p.winner_player_id }),
  createTournamentSchedule: async p => post('admin/tournament-schedules', p),
  updateTournamentSchedule: async p => put('admin/tournament-schedules/' + id(p, 'id'), p),
  loadDueTournamentSchedules: async () => get('admin/tournament-schedules', 'schedules'),
  loadArenaPassPartnerDeals: async () => get('arena-pass/deals', 'deals'),
  loadArenaPassPerks: async p => get('arena-pass/perks' + (p?.planId ? '?plan_id=' + encodeURIComponent(String(p.planId)) : ''), 'perks'),
  useArenaPassDiscountedEntry: async p => post('arena-pass/discounted-entries', { subscription_id: p.subscriptionId ?? p.subscription_id, tournament_id: p.tournamentId ?? p.tournament_id, registration_id: p.registrationId ?? p.registration_id }),
  loadMembershipTierPerks: async p => get('arena-pass/perks' + (p?.planId ? '?plan_id=' + encodeURIComponent(String(p.planId)) : ''), 'perks'),
  loadArenaPassSubscribers: async () => get('admin/arena-pass/subscribers', 'subscriptions'),
  saveEconomySettings: async p => patch('admin/economy-settings', p),
  loadMyPartnerProgramVideos: async () => get('partner-program/my-videos', 'videos'),
  loadActivePartnerProgramMembers: async () => get('admin/partner-program/members', 'members'),
  loadPartnerStatusEvents: async p => get('admin/partner-program/members/' + id(p,'playerId','player_id') + '/events', 'events'),
  suspendPartner: async p => patch('admin/partner-program/members/' + id(p,'playerId','player_id'), { status:'suspended', reason:p.reason }),
  reactivatePartner: async p => patch('admin/partner-program/members/' + id(p,'playerId','player_id'), { status:'active', reason:p.reason }),
  loadAllPartners: async () => get('admin/partners','partners'),
  createPartner: async p => post('admin/partners', p),
  updatePartner: async p => put('admin/partners/' + id(p,'id'), p),
  deletePartner: async p => del('admin/partners/' + id(p,'id')),
  setPartnerActive: async p => patch('admin/partners/' + id(p,'id') + '/active', { is_active:p.isActive ?? p.is_active }),
  reorderPartner: async p => put('admin/partners/' + id(p,'id'), { ...p, sort_order:p.sortOrder ?? p.sort_order }),
  loadActivePartnerProgramTerms: async () => { const r:any=await get('partner-program/terms'); return r.terms ? [r.terms] : []; },
  loadAllPartnerProgramTerms: async () => get('admin/partner-program/terms','terms'),
  publishPartnerProgramTerms: async p => post('admin/partner-program/terms', { content:p.content ?? p.terms_text }),
  removePartnerProgramVideo: async p => del('admin/partner-program/videos/' + id(p,'id','videoId')),
  updateArenaPassPlan: async p => { const payload: any = snake(p); payload.price_paise = Math.round(Number(p.price ?? p.monthlyPrice ?? p.monthly_price ?? 0) * 100); payload.discount_cap_paise = Math.round(Number(p.discountCap ?? p.discount_cap ?? 0) * 100); payload.monthly_coupon_value_paise = Math.round(Number(p.monthlyCouponValue ?? p.monthly_coupon_value ?? 0) * 100); payload.daily_withdrawal_cap_paise = Math.round(Number(p.dailyWithdrawalCap ?? p.daily_withdrawal_cap ?? 0) * 100); return put('admin/arena-pass/plans/' + id(p,'id'), payload); },
  updateArenaPassPlanDuration: async p => { const payload: any = snake(p); payload.price_paise = p.price_paise ?? Math.round(Number(p.price ?? 0) * 100); if (p.isActive != null) payload.is_active = p.isActive; return put('admin/arena-pass/durations/' + id(p,'id','durationId'), payload); },
};

// Do not fabricate routes for legacy actions that have not been ported yet.
export const HANDLERS: Record<string, Handler> = direct;
