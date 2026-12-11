import { action } from '@arena/firebase-data';

function updateGame() {
  return action('updateGame', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE games SET
        name = {{params.name}},
        slug = {{params.slug}},
        icon_url = {{params.iconUrl}},
        banner_url = {{params.bannerUrl}},
        description = {{params.description}},
        is_active = {{params.isActive}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateGame;
