import { action } from '@arena/firebase-data';

// Loads active perks for a specific membership tier (used on the player Arena
// Pass hub page's per-tier perk checklist).
function loadArenaPassPerks() {
  return action('loadArenaPassPerks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM arena_pass_perks
      WHERE is_active = TRUE
        AND (COALESCE({{params.planId}}::int, 0) = 0 OR plan_id = {{params.planId}}::int)
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadArenaPassPerks;
