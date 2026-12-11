import { action } from '@arena/firebase-data';

// Separate leaderboard scoped to active Arena Pass members, ranked by the
// same legitimate prize-winnings metric as the main leaderboard.
function loadMembershipLeaderboard() {
  return action('loadMembershipLeaderboard', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.id,
        p.username,
        p.avatar_url,
        p.total_wins,
        p.total_matches,
        g.name AS favorite_game_name,
        COALESCE(SUM(w.amount), 0) AS winnings
      FROM player_profiles p
      JOIN arena_pass_subscriptions s
        ON s.player_id = p.id AND s.status = 'active' AND s.current_period_end > NOW()
      LEFT JOIN games g ON g.id = p.favorite_game_id
      LEFT JOIN wallet_transactions w
        ON w.player_id = p.id
        AND w.type = 'prize'
        AND w.status = 'approved'
      GROUP BY p.id, p.username, p.avatar_url, p.total_wins, p.total_matches, g.name
      ORDER BY winnings DESC, p.total_wins DESC
      LIMIT 100;
    `,
  });
}

export default loadMembershipLeaderboard;
