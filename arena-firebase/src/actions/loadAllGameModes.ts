import { action } from '@arena/firebase-data';

function loadAllGameModes() {
  return action('loadAllGameModes', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT gm.*, g.name AS game_name
      FROM game_modes gm
      JOIN games g ON g.id = gm.game_id
      WHERE COALESCE({{params.gameId}}, '') = '' OR gm.game_id = {{params.gameId}}::int
      ORDER BY g.sort_order ASC, gm.sort_order ASC, gm.name ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllGameModes;
