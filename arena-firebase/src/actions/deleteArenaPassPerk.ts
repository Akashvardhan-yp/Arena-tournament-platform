import { action } from '@arena/firebase-data';

// Admin-only: remove a perk checklist item from a tier.
function deleteArenaPassPerk() {
  return action('deleteArenaPassPerk', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM arena_pass_perks WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteArenaPassPerk;
