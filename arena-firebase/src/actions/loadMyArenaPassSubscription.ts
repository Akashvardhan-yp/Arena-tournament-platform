import { action } from '@arena/firebase-data';

// Loads the player's most recent Arena Pass subscription with the owning
// tier's display info (badge, gradient, discounted-entry allowance) and
// legacy/grandfathered status, for the active-membership card on the hub page.
function loadMyArenaPassSubscription() {
  return action('loadMyArenaPassSubscription', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT s.*, p.name AS plan_name, p.tier_key, p.price AS plan_price,
        p.discount_percent, p.discount_cap, p.monthly_coupon_count, p.monthly_coupon_value,
        p.early_access_minutes, p.badge_label, p.badge_style, p.discounted_entries_per_month,
        p.has_exclusive_tournaments, p.has_leaderboard, p.has_partner_deals,
        p.has_priority_notifications, p.has_profile_customization,
        COALESCE((
          SELECT COUNT(*) FROM arena_pass_discounted_entries e
          WHERE e.subscription_id = s.id
            AND date_trunc('month', e.used_at) = date_trunc('month', NOW())
        ), 0) AS discounted_entries_used_this_month
      FROM arena_pass_subscriptions s
      JOIN arena_pass_plans p ON p.id = s.plan_id
      WHERE s.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY s.created_at DESC
      LIMIT 1;
    `,
  });
}

export default loadMyArenaPassSubscription;
