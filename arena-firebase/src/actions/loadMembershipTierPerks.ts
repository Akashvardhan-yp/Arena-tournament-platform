import { action } from '@arena/firebase-data';

// Loads all four membership tiers (Normal, Normal/Basic Pass, Pro Pass,
// Elite Pass) - including the always-free Normal tier - with their
// withdrawal caps and Sunday Special join cap, for the tier perks/comparison
// pages. Unlike loadArenaPassPlan, this includes the free tier and does not
// require any active subscription.
function loadMembershipTierPerks() {
  return action('loadMembershipTierPerks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        id, name, tier_key, badge_label, badge_style, is_free_tier,
        daily_withdrawal_cap, daily_withdrawal_request_cap, sunday_special_join_cap,
        discount_percent, discount_cap, monthly_coupon_count, monthly_coupon_value,
        early_access_minutes, has_exclusive_tournaments, has_leaderboard, has_partner_deals,
        has_priority_notifications, has_profile_customization, sort_order
      FROM arena_pass_plans
      WHERE is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadMembershipTierPerks;
