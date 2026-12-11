import { action } from '@arena/firebase-data';

function loadGames() {
  return action('loadGames', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM games
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadGames;
