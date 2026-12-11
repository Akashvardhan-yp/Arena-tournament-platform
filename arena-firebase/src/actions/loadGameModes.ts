import { action } from '@arena/firebase-data';

function loadGameModes() {
  return action('loadGameModes', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT gm.*, g.name AS game_name
      FROM game_modes gm
      JOIN games g ON g.id = gm.game_id
      WHERE gm.is_active = TRUE
        AND gm.game_id = {{params.gameId}}::int
      ORDER BY gm.sort_order ASC, gm.name ASC;
    `,
  });
}

export default loadGameModes;
