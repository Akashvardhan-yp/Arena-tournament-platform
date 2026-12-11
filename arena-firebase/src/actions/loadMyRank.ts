import { action } from '@arena/firebase-data';

function loadMyRank() {
  return action('loadMyRank', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH ranked AS (
        SELECT
          p.id,
          RANK() OVER (ORDER BY COALESCE(SUM(w.amount), 0) DESC, p.total_wins DESC) AS rank
        FROM player_profiles p
        LEFT JOIN wallet_transactions w
          ON w.player_id = p.id
          AND w.type = 'prize'
          AND w.status = 'approved'
        GROUP BY p.id, p.total_wins
      )
      SELECT rank FROM ranked WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default loadMyRank;
