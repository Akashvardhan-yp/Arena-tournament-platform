import { action } from '@arena/firebase-data';

function loadAllGames() {
  return action('loadAllGames', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT * FROM games
      ORDER BY sort_order ASC, name ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllGames;
