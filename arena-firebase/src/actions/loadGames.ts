import { action } from '@arena/firebase-data';

function loadGames() {
  return action('loadGames', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM games
      WHERE is_active = TRUE
      ORDER BY sort_order ASC, name ASC;
    `,
  });
}

export default loadGames;
