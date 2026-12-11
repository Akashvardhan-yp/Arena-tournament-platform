import { action } from '@arena/firebase-data';

function createMatch() {
  return action('createMatch', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO matches (tournament_id, round_number, match_number, player_a_id, player_b_id, scheduled_at, status)
      SELECT {{params.tournamentId}}::int,
        {{params.roundNumber}}::int,
        {{params.matchNumber}}::int,
        {{params.playerAId}}::int,
        {{params.playerBId}}::int,
        {{params.scheduledAt}}::timestamptz,
        {{params.status}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createMatch;
