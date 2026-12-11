import { action } from '@arena/firebase-data';

function loadTournamentCategories() {
  return action('loadTournamentCategories', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM tournament_categories
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadTournamentCategories;
