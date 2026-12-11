import { action } from '@arena/firebase-data';

function updateArenaPassPerk() {
  return action('updateArenaPassPerk', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE arena_pass_perks SET
        icon_key = {{params.iconKey}},
        title = {{params.title}},
        description = {{params.description}},
        is_active = {{params.isActive}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateArenaPassPerk;
