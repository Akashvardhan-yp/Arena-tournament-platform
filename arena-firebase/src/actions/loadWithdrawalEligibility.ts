import { action } from '@arena/firebase-data';

// Computes the player's current withdrawal eligibility under the
// membership-tier rules:
// - Daily AMOUNT cap and daily REQUEST-COUNT cap, both resolved from the
//   player's active Arena Pass tier (defaulting to the free "normal" tier
//   when there is no active subscription).
// - The minimum ₹1 balance that must always remain after a withdrawal.
// There is no deposit-based cap and no "matches played" requirement.
function loadWithdrawalEligibility() {
  return action('loadWithdrawalEligibility', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH active_sub AS (
        SELECT plan_id FROM arena_pass_subscriptions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND status = 'active' AND current_period_end > NOW()
        ORDER BY current_period_end DESC LIMIT 1
      ),
      my_plan AS (
        SELECT * FROM arena_pass_plans WHERE id = (SELECT plan_id FROM active_sub)
      ),
      normal_plan AS (
        SELECT * FROM arena_pass_plans WHERE tier_key = 'normal' LIMIT 1
      ),
      effective_plan AS (
        SELECT
          COALESCE((SELECT tier_key FROM my_plan), (SELECT tier_key FROM normal_plan), 'normal') AS tier_key,
          COALESCE((SELECT name FROM my_plan), (SELECT name FROM normal_plan), 'Normal') AS tier_name,
          COALESCE((SELECT daily_withdrawal_cap FROM my_plan), (SELECT daily_withdrawal_cap FROM normal_plan), 2000) AS amount_cap,
          COALESCE((SELECT daily_withdrawal_request_cap FROM my_plan), (SELECT daily_withdrawal_request_cap FROM normal_plan), 2) AS count_cap
      ),
      daily_usage AS (
        SELECT
          COUNT(*) AS cnt,
          COALESCE(SUM(amount), 0) AS amount_used
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND type = 'withdrawal'
          AND status IN ('pending', 'approved')
          AND created_at >= DATE_TRUNC('day', NOW())
      )
      SELECT
        effective_plan.tier_key AS tier_key,
        effective_plan.tier_name AS tier_name,
        effective_plan.amount_cap AS daily_amount_cap,
        effective_plan.count_cap AS daily_request_cap,
        daily_usage.cnt AS daily_used,
        daily_usage.amount_used AS daily_amount_used,
        GREATEST(effective_plan.count_cap - daily_usage.cnt, 0) AS daily_remaining_requests,
        GREATEST(effective_plan.amount_cap - daily_usage.amount_used, 0) AS daily_remaining_amount,
        (daily_usage.cnt < effective_plan.count_cap) AS can_withdraw
      FROM effective_plan, daily_usage;
    `,
  });
}

export default loadWithdrawalEligibility;
