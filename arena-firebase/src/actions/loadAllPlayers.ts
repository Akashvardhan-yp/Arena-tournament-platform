import { action } from '@arena/firebase-data';

function loadAllPlayers() {
  return action('loadAllPlayers', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT p.*, g.name AS favorite_game_name, COUNT(*) OVER() AS total_count
      FROM player_profiles p
      LEFT JOIN games g ON g.id = p.favorite_game_id
      WHERE
        COALESCE({{params.search}}, '') = ''
        OR p.username ILIKE {{ '%' + params.search + '%' }}
        OR p.user_email ILIKE {{ '%' + params.search + '%' }}
      ORDER BY p.created_at DESC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllPlayers;
