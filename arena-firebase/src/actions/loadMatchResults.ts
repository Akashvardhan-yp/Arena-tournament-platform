import { action } from '@arena/firebase-data';

function loadMatchResults() {
  return action('loadMatchResults', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT mr.*, p.username
      FROM match_results mr
      JOIN player_profiles p ON p.id = mr.player_id
      WHERE mr.match_id = {{params.matchId}}::int
      ORDER BY mr.rank_position ASC;
    `,
  });
}

export default loadMatchResults;
