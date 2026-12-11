import { action } from '@arena/firebase-data';

function createGame() {
  return action('createGame', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO games (name, slug, icon_url, banner_url, description, sort_order)
      SELECT {{params.name}}, {{params.slug}}, {{params.iconUrl}}, {{params.bannerUrl}}, {{params.description}}, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createGame;
