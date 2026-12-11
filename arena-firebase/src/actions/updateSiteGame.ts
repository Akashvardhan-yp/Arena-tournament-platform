import { action } from '@arena/firebase-data';

function updateSiteGame() {
  return action('updateSiteGame', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE site_games
      SET name = {{params.name}}, icon = {{params.icon}}, image_url = {{params.imageUrl}},
        description = {{params.description}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateSiteGame;
