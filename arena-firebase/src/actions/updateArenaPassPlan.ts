import { action } from '@arena/firebase-data';

// Admin-only: update a membership tier's marketing pricing text, discount
// rules, coupon wallet size/value, discounted-entry allowance, early-access
// window, perk toggles, badge, and active/most-popular status - no code
// change required. Per-duration prices are updated separately via
// updateArenaPassPlanDuration.
function updateArenaPassPlan() {
  return action('updateArenaPassPlan', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE arena_pass_plans SET
        name = {{params.name}},
        price = {{params.price}}::numeric,
        billing_period = {{params.billingPeriod}},
        discount_percent = {{params.discountPercent}}::numeric,
        discount_cap = {{params.discountCap}}::numeric,
        monthly_coupon_count = {{params.monthlyCouponCount}}::int,
        monthly_coupon_value = {{params.monthlyCouponValue}}::numeric,
        early_access_minutes = {{params.earlyAccessMinutes}}::int,
        discounted_entries_per_month = {{params.discountedEntriesPerMonth}}::int,
        badge_label = {{params.badgeLabel}},
        badge_style = {{params.badgeStyle}},
        is_most_popular = {{params.isMostPopular}}::boolean,
        has_exclusive_tournaments = {{params.hasExclusiveTournaments}}::boolean,
        has_leaderboard = {{params.hasLeaderboard}}::boolean,
        has_partner_deals = {{params.hasPartnerDeals}}::boolean,
        has_priority_notifications = {{params.hasPriorityNotifications}}::boolean,
        has_profile_customization = {{params.hasProfileCustomization}}::boolean,
        is_active = {{params.isActive}}::boolean,
        daily_withdrawal_cap = {{params.dailyWithdrawalCap}}::numeric,
        daily_withdrawal_request_cap = {{params.dailyWithdrawalRequestCap}}::int,
        sunday_special_join_cap = {{params.sundaySpecialJoinCap}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateArenaPassPlan;
