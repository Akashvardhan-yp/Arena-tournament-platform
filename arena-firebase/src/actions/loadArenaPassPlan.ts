import { action } from '@arena/firebase-data';

// Loads all active membership tiers (Pass, Pro, Elite) with their active
// per-duration pricing, for the player-facing Arena Pass hub page.
function loadArenaPassPlan() {
  return action('loadArenaPassPlan', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', d.id,
              'plan_id', d.plan_id,
              'duration_key', d.duration_key,
              'duration_months', d.duration_months,
              'price', d.price,
              'is_active', d.is_active,
              'sort_order', d.sort_order,
              'badge_label', d.badge_label
            ) ORDER BY d.sort_order
          ) FILTER (WHERE d.id IS NOT NULL AND d.is_active),
          '[]'
        ) AS durations
      FROM arena_pass_plans p
      LEFT JOIN arena_pass_plan_durations d ON d.plan_id = p.id
      WHERE p.is_active = TRUE AND p.is_free_tier = FALSE
      GROUP BY p.id
      ORDER BY p.sort_order ASC;
    `,
  });
}

export default loadArenaPassPlan;
