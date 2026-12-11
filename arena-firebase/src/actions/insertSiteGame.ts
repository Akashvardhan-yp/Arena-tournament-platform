import { action } from '@arena/firebase-data';

function insertSiteGame() {
  return action('insertSiteGame', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO site_games (name, icon, image_url, description, sort_order, is_active)
      SELECT {{params.name}}, {{params.icon}}, {{params.imageUrl}}, {{params.description}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertSiteGame;
