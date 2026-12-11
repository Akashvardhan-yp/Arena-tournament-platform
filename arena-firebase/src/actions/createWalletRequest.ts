import { action } from '@arena/firebase-data';

// Creates a withdrawal request. Enforced server-side so it can't be bypassed
// from the UI:
// - amount must meet the minimum withdrawal (₹50), any amount above that is
//   allowed (no "multiples of 5" restriction)
// - amount must not exceed the player's current available wallet balance
//   minus the ₹1 minimum balance that must always remain
// - daily withdrawal AMOUNT cap by membership tier: ₹2,000 (Normal),
//   ₹2,500 (Normal/Basic Pass), ₹3,000 (Pro Pass), ₹5,000 (Elite Pass)
// - daily withdrawal REQUEST-COUNT cap by tier: 2/day (Normal & Normal/Basic
//   Pass), 3/day (Pro Pass & Elite Pass)
// - the request is inserted as 'pending' with a 2h30m cancellable_until
//   window; cancellation/payout processing is handled elsewhere.
// If any rule fails, no row is inserted.
function createWalletRequest() {
  return action('createWalletRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH me AS (
        SELECT id FROM player_profiles
        WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND user_email = {{ user.email }}
      ),
      wallet_balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status IN ('approved', 'pending') AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      active_sub AS (
        SELECT plan_id FROM arena_pass_subscriptions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND status = 'active' AND current_period_end > NOW()
        ORDER BY current_period_end DESC LIMIT 1
      ),
      my_tier AS (
        SELECT COALESCE(
          (SELECT tier_key FROM arena_pass_plans WHERE id = (SELECT plan_id FROM active_sub)),
          'normal'
        ) AS tier_key
      ),
      tier_limits AS (
        SELECT
          COALESCE((SELECT daily_withdrawal_cap FROM arena_pass_plans WHERE tier_key = (SELECT tier_key FROM my_tier)), 2000) AS amount_cap,
          COALESCE((SELECT daily_withdrawal_request_cap FROM arena_pass_plans WHERE tier_key = (SELECT tier_key FROM my_tier)), 2) AS count_cap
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
      INSERT INTO wallet_transactions (
        player_id, type, amount, status, reference_note, upi_id, payout_method, gmail, cancellable_until
      )
      SELECT
        (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'withdrawal', {{params.amount}}::numeric, 'pending',
        {{params.referenceNote}}, {{params.upiId}}, {{params.payoutMethod}}, {{params.gmail}},
        NOW() + INTERVAL '150 minutes'
      FROM me, wallet_balance, tier_limits, daily_usage
      WHERE {{params.amount}}::numeric >= 50
        AND {{params.amount}}::numeric <= (wallet_balance.balance - 1)
        AND daily_usage.cnt < tier_limits.count_cap
        AND (daily_usage.amount_used + {{params.amount}}::numeric) <= tier_limits.amount_cap
      RETURNING *;
    `,
  });
}

export default createWalletRequest;
