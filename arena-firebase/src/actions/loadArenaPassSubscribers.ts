import { action } from '@arena/firebase-data';

// Admin visibility: subscribers across all tiers and durations, including
// legacy (grandfathered) status, for the Subscribers management tab.
function loadArenaPassSubscribers() {
  return action('loadArenaPassSubscribers', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT s.*, p.username, p.user_email,
        COALESCE(pl.name, 'Legacy membership') AS plan_name, pl.tier_key,
        pl.price AS plan_price, pl.badge_label,
        COUNT(*) OVER() AS total_count
      FROM arena_pass_subscriptions s
      JOIN player_profiles p ON p.id = s.player_id
      LEFT JOIN arena_pass_plans pl ON pl.id = s.plan_id
      WHERE (COALESCE({{params.search}}, '') = ''
        OR p.username ILIKE {{ '%' + params.search + '%' }}
        OR p.user_email ILIKE {{ '%' + params.search + '%' }})
        AND (COALESCE({{params.tierKey}}, '') = '' OR pl.tier_key = {{params.tierKey}})
      ORDER BY s.status = 'active' DESC, s.current_period_end DESC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadArenaPassSubscribers;
