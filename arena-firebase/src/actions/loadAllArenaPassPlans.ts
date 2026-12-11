import { action } from '@arena/firebase-data';

// Loads every membership tier together with its per-duration pricing rows,
// used by both the player-facing pricing grid and the admin plan manager.
function loadAllArenaPassPlans() {
  return action('loadAllArenaPassPlans', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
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
          ) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS durations
      FROM arena_pass_plans p
      LEFT JOIN arena_pass_plan_durations d ON d.plan_id = p.id
      GROUP BY p.id
      ORDER BY p.sort_order ASC, p.id ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllArenaPassPlans;
