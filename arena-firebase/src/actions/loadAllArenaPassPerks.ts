import { action } from '@arena/firebase-data';

// Admin: loads every perk across all tiers, with the owning tier's key/name
// for grouping in the perks management UI.
function loadAllArenaPassPerks() {
  return action('loadAllArenaPassPerks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT pk.*, pl.tier_key, pl.name AS plan_name
      FROM arena_pass_perks pk
      JOIN arena_pass_plans pl ON pl.id = pk.plan_id
      ORDER BY pl.sort_order ASC, pk.sort_order ASC, pk.id ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllArenaPassPerks;
