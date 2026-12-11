import { action } from '@arena/firebase-data';

function loadLeaderboardToday() {
  return action('loadLeaderboardToday', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.id,
        p.username,
        p.avatar_url,
        g.name AS favorite_game_name,
        COALESCE(SUM(w.amount), 0) AS winnings
      FROM player_profiles p
      LEFT JOIN games g ON g.id = p.favorite_game_id
      JOIN wallet_transactions w
        ON w.player_id = p.id
        AND w.type = 'prize'
        AND w.status = 'approved'
        AND w.created_at >= DATE_TRUNC('day', NOW())
        AND w.created_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'
      GROUP BY p.id, p.username, p.avatar_url, g.name
      ORDER BY winnings DESC, p.username ASC
      LIMIT 100;
    `,
  });
}

export default loadLeaderboardToday;
