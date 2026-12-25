export type TournamentStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';

export interface GameMode {
  id: number;
  game_id: number;
  name: string;
  icon_url: string | null;
  team_size: number;
  mode_type: string;
  team_size_label?: string | null;
  total_players?: number | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  game_name?: string | null;
}
export type RegistrationStatus = 'registered' | 'checked_in' | 'eliminated' | 'winner';
export type MatchStatus = 'pending' | 'live' | 'completed';
export type WalletTxType = 'deposit' | 'withdrawal' | 'entry_fee' | 'prize' | 'refund' | 'transfer_out' | 'transfer_in';
export type WalletTxStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type WalletPayoutMethod = 'upi' | 'redeem_code';
export type CoinTxType = 'checkin' | 'join' | 'win' | 'entry_spend' | 'admin_adjust';
export type NotificationType = 'info' | 'success' | 'warning' | 'error';
export type PlayerStatus = 'active' | 'suspended';

export interface Game {
  id: number;
  name: string;
  slug: string;
  icon_url: string | null;
  banner_url: string | null;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PlayerProfile {
  id: number;
  user_email: string;
  username: string;
  avatar_url: string | null;
  favorite_game_id: number | null;
  bio: string | null;
  status: PlayerStatus;
  total_wins: number;
  total_matches: number;
  points: number;
  created_at: string;
  updated_at: string;
  wallet_balance?: number;
  coin_balance?: number;
  favorite_game_name?: string;
  referral_code?: string | null;
  referred_by_player_id?: number | null;
  birthday?: string | null;
  is_program_partner?: boolean;
  partner_status?: PartnerProgramMemberStatus;
  is_approved_creator?: boolean;
  total_count?: number;
}

export interface Tournament {
  id: number;
  game_id: number;
  title: string;
  mode_id: number | null;
  status: TournamentStatus;
  entry_fee: number;
  prize_pool: number;
  max_participants: number;
  rules: string | null;
  banner_url: string | null;
  start_time: string | null;
  end_time: string | null;
  is_featured: boolean;
  is_sunday_special: boolean;
  entry_coins: number;
  arena_pass_eligible: boolean;
  arena_pass_early_access: boolean;
  category: TournamentCategory;
  type_name?: string | null;
  team_size_override?: number | null;
  per_kill_amount: number;
  room_id?: string | null;
  room_password?: string | null;
  created_at: string;
  updated_at: string;
  game_name?: string;
  game_slug?: string;
  game_icon_url?: string | null;
  registered_count?: number;
  mode_name?: string | null;
  mode_type?: string | null;
  team_size?: number | null;
  check_in_available?: boolean;
}

export type ArenaPassTierKey = 'normal' | 'pass' | 'pro' | 'elite';

export type TournamentCategory =
  | 'regular'
  | 'saturday_special'
  | 'sunday_special'
  | 'premium'
  | 'challenger'
  | 'elite'
  | 'creator'
  | 'igl';
export type ArenaPassDurationKey = 'monthly' | '3_months' | '6_months' | 'yearly';

export interface ArenaPassPlanDuration {
  id: number;
  plan_id: number;
  duration_key: ArenaPassDurationKey;
  duration_months: number;
  price: number;
  is_active: boolean;
  sort_order: number;
  badge_label?: string | null;
}

export interface ArenaPassPlan {
  id: number;
  name: string;
  price: number;
  billing_period: string;
  discount_percent: number;
  discount_cap: number;
  monthly_coupon_count: number;
  monthly_coupon_value: number;
  early_access_minutes: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  tier_key: ArenaPassTierKey;
  badge_label: string;
  badge_style: string;
  is_most_popular: boolean;
  discounted_entries_per_month: number;
  has_exclusive_tournaments: boolean;
  has_leaderboard: boolean;
  has_partner_deals: boolean;
  has_priority_notifications: boolean;
  has_profile_customization: boolean;
  is_free_tier: boolean;
  daily_withdrawal_cap: number;
  daily_withdrawal_request_cap: number;
  sunday_special_join_cap: number;
  durations?: ArenaPassPlanDuration[];
}

export interface ArenaPassSubscription {
  id: number;
  player_id: number;
  plan_id: number;
  status: 'active' | 'cancelled' | 'expired';
  started_at: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  streak_months: number;
  duration_key: ArenaPassDurationKey;
  duration_months: number;
  is_legacy: boolean;
  legacy_upgrade_tier_id: number | null;
  legacy_upgrade_duration_key: ArenaPassDurationKey | null;
  plan_name?: string;
  plan_price?: number;
  tier_key?: ArenaPassTierKey;
  badge_label?: string;
  badge_style?: string;
  discount_percent?: number;
  discount_cap?: number;
  monthly_coupon_count?: number;
  monthly_coupon_value?: number;
  early_access_minutes?: number;
  discounted_entries_per_month?: number;
  has_exclusive_tournaments?: boolean;
  has_leaderboard?: boolean;
  has_partner_deals?: boolean;
  has_priority_notifications?: boolean;
  has_profile_customization?: boolean;
  discounted_entries_used_this_month?: number;
}

export interface PassCoupon {
  id: number;
  player_id: number;
  subscription_id: number | null;
  plan_id: number | null;
  tier_key: ArenaPassTierKey | null;
  code: string;
  value: number;
  status: 'available' | 'used' | 'expired';
  issued_at: string;
  expires_at: string | null;
  used_at: string | null;
  used_tournament_id: number | null;
}

export interface ArenaPassPartnerDeal {
  id: number;
  title: string;
  description: string | null;
  category: string | null;
  logo_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  is_active: boolean;
  sort_order: number;
  eligible_plan_ids?: number[];
  eligible_tier_keys?: ArenaPassTierKey[];
}

export interface ArenaPassPerk {
  id: number;
  plan_id: number;
  icon_key: string;
  title: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface TournamentTierEligibility {
  id: number;
  tournament_id: number;
  plan_id: number;
  early_access_minutes: number;
  tier_key?: ArenaPassTierKey;
  badge_label?: string;
}

export interface Registration {
  id: number;
  tournament_id: number;
  player_id: number;
  team_name: string | null;
  status: RegistrationStatus;
  seed: number | null;
  registered_at: string;
  slot_number: number | null;
  team_index: number | null;
  team_slot: string | null;
  in_game_name: string | null;
  booked_by_player_id: number | null;
  amount_paid: number;
  username?: string;
  avatar_url?: string | null;
  booked_by_username?: string | null;
  is_arena_pass_member?: boolean;
}

export interface SlotInfo {
  slot_number: number;
  team_index: number | null;
  team_slot: string | null;
  in_game_name: string | null;
  player_id: number | null;
  booked_by_player_id: number | null;
  amount_paid: number;
  username: string | null;
  booked_by_username: string | null;
}

export interface Match {
  id: number;
  tournament_id: number;
  round_number: number;
  match_number: number;
  player_a_id: number | null;
  player_b_id: number | null;
  player_a_score: number | null;
  player_b_score: number | null;
  winner_id: number | null;
  status: MatchStatus;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
  player_a_name?: string | null;
  player_b_name?: string | null;
}

export interface MatchResult {
  id: number;
  match_id: number;
  player_id: number;
  rank_position: number;
  kills: number;
  payout_player_id?: number | null;
  kill_amount?: number;
  rank_prize_amount?: number;
  total_payout?: number;
  created_at: string;
  username?: string;
}



export interface DailyQuest {
  id: number;
  player_id: number;
  quest_date: string;
  checked_in: boolean;
  checkin_streak: number;
  join_count: number;
  win_count: number;
  kill_count: number;
  claimed: boolean;
  claimed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CoinTransaction {
  id: number;
  player_id: number;
  type: CoinTxType;
  amount: number;
  reference_note: string | null;
  tournament_id: number | null;
  created_at: string;
}

export type DepositMethod = 'manual_upi' | 'gateway';

export interface WalletTransaction {
  id: number;
  withdrawal_request_id?: number | null;
  player_id: number;
  type: WalletTxType;
  amount: number;
  status: WalletTxStatus;
  reference_note: string | null;
  tournament_id?: number | null;
  match_id?: number | null;
  upi_id: string | null;
  payout_method: WalletPayoutMethod | null;
  gmail: string | null;
  redeem_code: string | null;
  reviewed_by: string | null;
  client_ref: string | null;
  deposit_method: DepositMethod | null;
  payer_upi_id: string | null;
  created_at: string;
  updated_at?: string;
  username?: string;
  user_email?: string;
  matches_since_deposit?: number;
  required_matches?: number;
  max_withdrawable_now?: number;
  fee_amount?: number;
  display_fee_amount?: number;
  net_amount?: number;
  cancellable_until?: string | null;
  cancelled_at?: string | null;
  session_expires_at?: string | null;
  utr_number?: string | null;
  counterparty_player_id?: number | null;
  counterparty_username?: string | null;
  transfer_pair_id?: number | null;
}

export interface AppVersion {
  id: number;
  version_label: string;
  release_notes: string;
  download_url: string;
  created_by: string | null;
  created_at: string;
  confirmed_count?: number;
  total_players?: number;
}

export interface UpiPaymentSetting {
  id: number;
  upi_id: string;
  qr_image_url?: string | null;
  label: string | null;
  is_active: boolean;
  is_primary: boolean;
  sort_order: number;
  usage_count: number;
  last_used_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpiRotationSetting {
  id: number;
  rotate_usage: boolean;
  updated_by: string | null;
  updated_at: string;
}

export type DepositMode = 'manual_upi' | 'gateway' | 'both';

export interface DepositModeSetting {
  id: number;
  deposit_mode: DepositMode;
  updated_by: string | null;
  updated_at: string;
}

export type PaymentGatewayProvider = 'razorpay' | 'cashfree' | 'stripe' | 'zapupi' | 'other';

export interface PaymentGatewaySetting {
  id: number;
  gateway_name: string;
  provider: PaymentGatewayProvider;
  api_key: string;
  api_key_present?: boolean;
  api_secret: string | null;
  mode: 'test' | 'live';
  is_active: boolean;
  is_primary: boolean;
  supports_deposits: boolean;
  supports_payouts: boolean;
  is_primary_payout: boolean;
  extra_config: Record<string, unknown> | null;
  sort_order: number;
  usage_count: number;
  last_used_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayoutGatewayRotationSetting {
  id: number;
  rotate_usage: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface PaymentGatewayRotationSetting {
  id: number;
  rotate_usage: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface Notification {
  id: number;
  player_id: number;
  title: string;
  message: string;
  type: NotificationType;
  is_read: boolean;
  created_at: string;
}

export interface ContentBlock {
  id: number;
  block_key: string;
  title: string | null;
  subtitle: string | null;
  image_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type ConversationStatus = 'bot' | 'awaiting_agent' | 'resolved';
export type MessageSenderType = 'player' | 'bot' | 'admin' | 'system';

export interface SupportFaqItem {
  id: number;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupportConversation {
  id: number;
  player_id: number;
  status: ConversationStatus;
  assigned_admin_email: string | null;
  player_unread_count: number;
  admin_unread_count: number;
  last_message_preview: string | null;
  last_message_at: string;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
  username?: string;
  user_email?: string;
  avatar_url?: string | null;
}

export interface SupportMessage {
  id: number;
  conversation_id: number;
  sender_type: MessageSenderType;
  sender_label: string | null;
  body: string;
  created_at: string;
}

export interface CommunityPost {
  id: number;
  author_email: string;
  author_name: string;
  title: string;
  body: string;
  image_url: string | null;
  is_pinned: boolean;
  poll_id: number | null;
  poll_status: PollStatus | null;
  created_at: string;
  updated_at: string;
  poll?: Poll | null;
}

export type PollStatus = 'active' | 'closed';

export interface PollOptionResult {
  id: number;
  poll_id: number;
  option_text: string;
  sort_order: number;
  vote_count: number;
}

export interface Poll {
  id: number;
  question: string;
  status: PollStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  total_votes?: number;
  my_option_id?: number | null;
  options?: PollOptionResult[];
}

export type GiveawayStatus = 'active' | 'ended';

export interface Giveaway {
  id: number;
  title: string;
  description: string | null;
  prize: string;
  image_url: string | null;
  status: GiveawayStatus;
  ends_at: string;
  winner_player_id: number | null;
  announced_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  entry_count?: number;
  has_entered?: boolean;
  winner_username?: string | null;
}

export interface TournamentSchedule {
  id: number;
  game_id: number;
  mode_id: number | null;
  title_template: string;
  daily_time: string;
  max_participants: number;
  prize_pool: number;
  rules: string | null;
  banner_url: string | null;
  is_featured: boolean;
  sunday_special_on_sunday: boolean;
  entry_coins: number;
  sunday_entry_coins: number;
  reserve_all_slots: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  game_name?: string;
  mode_name?: string | null;
  team_size?: number | null;
}

export type CouponOrderStatus = 'processing' | 'delivered' | 'failed';
export type CouponPaymentMethod = 'coins_wallet' | 'payment';

export interface CouponBrand {
  id: number;
  name: string;
  logo_url: string | null;
  discount_percent: number;
  coins_per_ten_rupees: number;
  min_amount: number;
  max_amount: number;
  is_active: boolean;
  in_stock: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CouponOrder {
  id: number;
  player_id: number;
  brand_id: number;
  face_amount: number;
  discount_percent: number;
  amount_charged: number;
  payment_method: CouponPaymentMethod;
  coins_spent: number;
  cash_spent: number;
  delivery_email: string;
  status: CouponOrderStatus;
  redeem_code: string | null;
  client_ref: string | null;
  wallet_transaction_id: number | null;
  fulfilled_by: string | null;
  fulfilled_at: string | null;
  created_at: string;
  updated_at: string;
  brand_name?: string;
  brand_logo_url?: string | null;
  username?: string;
  user_email?: string;
}

export interface StoreCategory {
  id: number;
  name: string;
  slug: string;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface StoreProductVariant {
  id: number;
  product_id: number;
  name: string;
  options: string | null;
  price: number;
  stock_quantity: number;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface StoreProduct {
  id: number;
  category_id: number | null;
  name: string;
  description: string | null;
  image_url: string | null;
  gallery_urls: string | null;
  price: number;
  original_price: number | null;
  discount_percent: number;
  rating: number;
  stock_quantity: number;
  out_of_stock: boolean;
  is_best_seller: boolean;
  is_new_arrival: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  category_name?: string | null;
  category_slug?: string | null;
  variants?: StoreProductVariant[];
}

export interface WishlistProduct extends StoreProduct {
  wishlist_id: number;
  saved_at: string;
}

export interface StoreAddress {
  id: number;
  player_id: number;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export type StoreOrderStatus = 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type StoreOrderPaymentMethod = 'wallet' | 'payment';

export interface StoreOrderItem {
  id: number;
  productId: number | null;
  productName: string;
  productImageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  variantId?: number | null;
  variantName?: string | null;
  variantOptions?: string | null;
}

export interface StoreOrder {
  id: number;
  player_id: number;
  address_id: number | null;
  status: StoreOrderStatus;
  payment_method: StoreOrderPaymentMethod;
  subtotal: number;
  total_amount: number;
  client_ref: string | null;
  wallet_transaction_id: number | null;
  shipping_full_name: string | null;
  shipping_phone: string | null;
  shipping_line1: string | null;
  shipping_line2: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_pincode: string | null;
  tracking_number: string | null;
  created_at: string;
  updated_at: string;
  items: StoreOrderItem[];
  username?: string;
  user_email?: string;
}

export interface CartItem {
  productId: number;
  variantId: number | null;
  variantName: string | null;
  variantOptions: string | null;
  name: string;
  imageUrl: string | null;
  price: number;
  quantity: number;
  maxQuantity: number;
}

export interface Partner {
  id: number;
  name: string;
  description: string | null;
  website_url: string;
  logo_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type SocialMediaPlatform =
  | 'YouTube'
  | 'Instagram'
  | 'Facebook'
  | 'Twitter/X'
  | 'Discord'
  | 'Twitch'
  | 'TikTok'
  | 'LinkedIn';

export interface SocialMediaAccount {
  id: number;
  platform: string;
  description: string | null;
  profile_url: string;
  website_url: string | null;
  logo_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type PartnerProgramApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface PartnerProgramTerms {
  id: number;
  version: number;
  content: string;
  is_active: boolean;
  created_at: string;
}

export interface PartnerProgramApplication {
  id: number;
  player_id: number;
  channel_name: string;
  platform_links: string | null;
  audience_size: string | null;
  pitch: string;
  status: PartnerProgramApplicationStatus;
  terms_version_accepted: number;
  terms_accepted_at: string;
  reviewed_by: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  username?: string;
  user_email?: string;
  total_count?: number;
}

export interface PartnerProgramVideo {
  id: number;
  player_id: number;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  status: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  uploaded_by_role: 'admin' | 'creator';
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  username?: string;
  avatar_url?: string | null;
  liked_by_me?: boolean;
  total_count?: number;
}

export interface CreatorFeedPost {
  id: number;
  player_id: number;
  author_role: 'admin' | 'creator';
  caption: string | null;
  image_url: string;
  poll_id: number | null;
  status: string;
  removed_by: string | null;
  removed_reason: string | null;
  removed_at: string | null;
  created_at: string;
  updated_at: string;
  username?: string;
  avatar_url?: string | null;
  poll?: Poll | null;
}

export interface PartnerProgramVideoComment {
  id: number;
  video_id: number;
  player_id: number;
  comment: string;
  created_at: string;
  username?: string;
  avatar_url?: string | null;
  total_count?: number;
}

export type PartnerProgramMemberStatus = 'none' | 'active' | 'suspended';

export interface PartnerProgramStatusEvent {
  id: number;
  player_id: number;
  action: 'suspended' | 'reactivated';
  reason: string | null;
  performed_by: string;
  created_at: string;
}

export interface PartnerProgramMember {
  player_id: number;
  username: string;
  user_email: string;
  avatar_url: string | null;
  partner_status: PartnerProgramMemberStatus;
  total_count?: number;
}

export interface PlatformTerms {
  id: number;
  version: number;
  content: string;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
}
