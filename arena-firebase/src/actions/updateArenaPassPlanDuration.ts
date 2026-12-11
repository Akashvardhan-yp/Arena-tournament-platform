import { action } from '@arena/firebase-data';

// Admin-only: override the price for a specific tier + duration combination
// (Monthly / 3 Months / 6 Months / Yearly), or toggle it inactive so players
// cannot pick it during checkout.
function updateArenaPassPlanDuration() {
  return action('updateArenaPassPlanDuration', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE arena_pass_plan_durations SET
        price = {{params.price}}::numeric,
        is_active = {{params.isActive}}::boolean,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateArenaPassPlanDuration;
