import { action } from '@arena/firebase-data';

function loadMatchesByTournament() {
  return action('loadMatchesByTournament', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        m.*,
        pa.username AS player_a_name,
        pb.username AS player_b_name,
        pw.username AS winner_name
      FROM matches m
      LEFT JOIN player_profiles pa ON pa.id = m.player_a_id
      LEFT JOIN player_profiles pb ON pb.id = m.player_b_id
      LEFT JOIN player_profiles pw ON pw.id = m.winner_id
      WHERE m.tournament_id = {{params.tournamentId}}::int
      ORDER BY m.round_number ASC, m.match_number ASC;
    `,
  });
}

export default loadMatchesByTournament;
