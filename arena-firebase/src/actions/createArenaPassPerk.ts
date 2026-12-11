import { action } from '@arena/firebase-data';

// Admin-only: add a new perk checklist item to a specific membership tier.
function createArenaPassPerk() {
  return action('createArenaPassPerk', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order)
      SELECT {{params.planId}}::int, {{params.iconKey}}, {{params.title}}, {{params.description}},
        COALESCE({{params.sortOrder}}::int, 0)
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createArenaPassPerk;
