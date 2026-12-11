import { action } from '@arena/firebase-data';

function loadSiteGames() {
  return action('loadSiteGames', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM site_games
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadSiteGames;
