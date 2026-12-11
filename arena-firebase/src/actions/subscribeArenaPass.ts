import { action } from '@arena/firebase-data';

// Creates (or renews) an Arena Pass subscription for a chosen tier + duration,
// charging the duration's price from the player's wallet balance (same ledger
// used across the app). If the wallet balance is insufficient the whole
// operation is a no-op and `success` is returned as false so the UI can show
// the Insufficient Balance flow instead of silently activating membership.
// On success, records a payment order, deducts the wallet, and issues the
// tier's monthly promotional coupon wallet (scaled by the number of months
// purchased). On a player's very first paid subscription, also issues
// referral reward coupons to both the new member and whoever referred them
// (plus a bonus coupon for the referrer). New subscriptions are never
// legacy - only pre-existing subscriptions from before multi-tier launch are
// grandfathered. Server-side generated coupon codes avoid collisions.
function subscribeArenaPass() {
  return action('subscribeArenaPass', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH plan AS (
        SELECT * FROM arena_pass_plans WHERE id = {{params.planId}}::int AND is_active = TRUE
      ),
      duration AS (
        SELECT * FROM arena_pass_plan_durations
        WHERE plan_id = {{params.planId}}::int AND duration_key = {{params.durationKey}} AND is_active = TRUE
      ),
      me AS (
        SELECT id, referred_by_player_id FROM player_profiles
        WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND user_email = {{ user.email }}
      ),
      wallet_balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status IN ('approved', 'pending') AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM me)
      ),
      can_pay AS (
        SELECT (
          EXISTS (SELECT 1 FROM me)
          AND EXISTS (SELECT 1 FROM plan)
          AND EXISTS (SELECT 1 FROM duration)
          AND (SELECT balance FROM wallet_balance) >= (SELECT price FROM duration)
        ) AS ok
      ),
      is_first_subscription AS (
        SELECT NOT EXISTS (
          SELECT 1 FROM arena_pass_subscriptions WHERE player_id = (SELECT id FROM me)
        ) AS value
      ),
      new_sub AS (
        INSERT INTO arena_pass_subscriptions (
          player_id, plan_id, status, started_at, current_period_end, streak_months,
          duration_key, duration_months, is_legacy
        )
        SELECT me.id, plan.id, 'active', NOW(), NOW() + (duration.duration_months || ' months')::interval,
          duration.duration_months + COALESCE((
            SELECT streak_months FROM arena_pass_subscriptions
            WHERE player_id = me.id AND current_period_end > NOW() - INTERVAL '5 days'
            ORDER BY created_at DESC LIMIT 1
          ), 0),
          duration.duration_key, duration.duration_months, FALSE
        FROM me, plan, duration, can_pay
        WHERE can_pay.ok
        RETURNING id, player_id, plan_id
      ),
      wallet_charge AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note)
        SELECT new_sub.player_id, 'entry_fee', duration.price, 'approved', plan.name || ' subscription (' || duration.duration_key || ')'
        FROM new_sub, plan, duration
        RETURNING id
      ),
      order_row AS (
        INSERT INTO arena_pass_payment_orders (player_id, plan_id, subscription_id, amount, status, payment_method, reference_note, duration_key, duration_months)
        SELECT new_sub.player_id, new_sub.plan_id, new_sub.id, duration.price, 'paid', 'wallet', plan.name || ' subscription', duration.duration_key, duration.duration_months
        FROM new_sub, plan, duration
        RETURNING id
      ),
      coupons AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT
          new_sub.player_id,
          new_sub.id,
          plan.id,
          plan.tier_key,
          'PASS-' || UPPER(plan.tier_key) || '-' || UPPER(SUBSTRING(MD5(new_sub.id || '-' || gs || '-' || RANDOM()::text), 1, 6)),
          plan.monthly_coupon_value,
          'available',
          NOW() + (LEAST(gs, duration.duration_months) * 30 || ' days')::interval
        FROM new_sub, plan, duration, generate_series(1, plan.monthly_coupon_count * duration.duration_months) AS gs
        RETURNING id
      ),
      referrer_coupon AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT me.referred_by_player_id, NULL, plan.id, plan.tier_key,
          'REF-' || UPPER(SUBSTRING(MD5('referrer-' || me.id || '-' || RANDOM()::text), 1, 6)),
          plan.monthly_coupon_value, 'available', NOW() + INTERVAL '60 days'
        FROM me, plan, is_first_subscription, new_sub
        WHERE is_first_subscription.value AND me.referred_by_player_id IS NOT NULL
        RETURNING id
      ),
      referrer_bonus_coupon AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT me.referred_by_player_id, NULL, plan.id, plan.tier_key,
          'REFBONUS-' || UPPER(SUBSTRING(MD5('bonus-' || me.id || '-' || RANDOM()::text), 1, 6)),
          plan.monthly_coupon_value, 'available', NOW() + INTERVAL '60 days'
        FROM me, plan, is_first_subscription, new_sub
        WHERE is_first_subscription.value AND me.referred_by_player_id IS NOT NULL
        RETURNING id
      ),
      referred_coupon AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT new_sub.player_id, new_sub.id, plan.id, plan.tier_key,
          'REFWELCOME-' || UPPER(SUBSTRING(MD5('welcome-' || new_sub.id || '-' || RANDOM()::text), 1, 6)),
          plan.monthly_coupon_value, 'available', NOW() + INTERVAL '60 days'
        FROM new_sub, plan, me, is_first_subscription
        WHERE is_first_subscription.value AND me.referred_by_player_id IS NOT NULL
        RETURNING id
      ),
      referral_reward_row AS (
        INSERT INTO arena_pass_referral_rewards (referrer_player_id, referred_player_id, subscription_id, referrer_coupon_id, referred_coupon_id, bonus_coupon_id)
        SELECT me.referred_by_player_id, me.id, new_sub.id,
          (SELECT id FROM referrer_coupon), (SELECT id FROM referred_coupon), (SELECT id FROM referrer_bonus_coupon)
        FROM me, new_sub, is_first_subscription
        WHERE is_first_subscription.value AND me.referred_by_player_id IS NOT NULL
        ON CONFLICT (referred_player_id) DO NOTHING
        RETURNING id
      )
      SELECT
        (SELECT ok FROM can_pay) AS success,
        (SELECT id FROM new_sub) AS subscription_id,
        (SELECT balance FROM wallet_balance) AS wallet_balance_before,
        (SELECT price FROM duration) AS plan_price;
    `,
  });
}

export default subscribeArenaPass;
