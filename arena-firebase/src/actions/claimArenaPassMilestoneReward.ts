import { action } from '@arena/firebase-data';

// Issues a one-time promotional coupon for the player's birthday (matching
// month/day) or subscription anniversary (matching month/day of started_at),
// once per calendar year per milestone type. Safe to call repeatedly - the
// unique constraint on (player_id, milestone_type, reward_year) prevents
// duplicate issuance. Reward is a promotional coupon only, never cash.
function claimArenaPassMilestoneReward() {
  return action('claimArenaPassMilestoneReward', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH sub AS (
        SELECT s.id AS subscription_id, s.player_id, s.started_at, s.plan_id, p.monthly_coupon_value
        FROM arena_pass_subscriptions s
        JOIN arena_pass_plans p ON p.id = s.plan_id
        WHERE s.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND s.status = 'active' AND s.current_period_end > NOW()
        ORDER BY s.created_at DESC
        LIMIT 1
      ),
      me AS (
        SELECT id, birthday FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      eligible AS (
        SELECT
          sub.subscription_id, sub.player_id, sub.monthly_coupon_value,
          (me.birthday IS NOT NULL
            AND EXTRACT(MONTH FROM me.birthday) = EXTRACT(MONTH FROM NOW())
            AND EXTRACT(DAY FROM me.birthday) = EXTRACT(DAY FROM NOW())
          ) AS is_birthday,
          (EXTRACT(MONTH FROM sub.started_at) = EXTRACT(MONTH FROM NOW())
            AND EXTRACT(DAY FROM sub.started_at) = EXTRACT(DAY FROM NOW())
          ) AS is_anniversary
        FROM sub, me
      ),
      birthday_coupon AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT eligible.player_id, eligible.subscription_id, sub.plan_id, pl.tier_key,
          'BDAY-' || UPPER(SUBSTRING(MD5(eligible.player_id || '-' || EXTRACT(YEAR FROM NOW()) || '-' || RANDOM()::text), 1, 6)),
          eligible.monthly_coupon_value, 'available', NOW() + INTERVAL '14 days'
        FROM eligible, sub
        JOIN arena_pass_plans pl ON pl.id = sub.plan_id
        WHERE is_birthday
        RETURNING id
      ),
      birthday_record AS (
        INSERT INTO arena_pass_milestone_rewards (player_id, subscription_id, milestone_type, coupon_id, reward_year)
        SELECT eligible.player_id, eligible.subscription_id, 'birthday', (SELECT id FROM birthday_coupon), EXTRACT(YEAR FROM NOW())::int
        FROM eligible WHERE is_birthday
        ON CONFLICT (player_id, milestone_type, reward_year) DO NOTHING
        RETURNING id
      ),
      anniversary_coupon AS (
        INSERT INTO pass_coupons (player_id, subscription_id, plan_id, tier_key, code, value, status, expires_at)
        SELECT eligible.player_id, eligible.subscription_id, sub.plan_id, pl.tier_key,
          'ANNIV-' || UPPER(SUBSTRING(MD5(eligible.player_id || '-' || EXTRACT(YEAR FROM NOW()) || '-' || RANDOM()::text), 1, 6)),
          eligible.monthly_coupon_value, 'available', NOW() + INTERVAL '14 days'
        FROM eligible, sub
        JOIN arena_pass_plans pl ON pl.id = sub.plan_id
        WHERE is_anniversary
        RETURNING id
      ),
      anniversary_record AS (
        INSERT INTO arena_pass_milestone_rewards (player_id, subscription_id, milestone_type, coupon_id, reward_year)
        SELECT eligible.player_id, eligible.subscription_id, 'anniversary', (SELECT id FROM anniversary_coupon), EXTRACT(YEAR FROM NOW())::int
        FROM eligible WHERE is_anniversary
        ON CONFLICT (player_id, milestone_type, reward_year) DO NOTHING
        RETURNING id
      )
      SELECT
        (SELECT COUNT(*) FROM birthday_record) AS birthday_issued,
        (SELECT COUNT(*) FROM anniversary_record) AS anniversary_issued;
    `,
  });
}

export default claimArenaPassMilestoneReward;
