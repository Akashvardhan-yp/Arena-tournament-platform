import { action } from '@arena/firebase-data';

function updateMatchResult() {
  return action('updateMatchResult', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH previous AS (
        SELECT status, winner_id, player_a_id, player_b_id FROM matches WHERE id = {{params.id}}::int
      ),
      updated AS (
        UPDATE matches SET
          player_a_score = {{params.playerAScore}}::int,
          player_b_score = {{params.playerBScore}}::int,
          winner_id = {{params.winnerId}}::int,
          status = {{params.status}},
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING id, status, winner_id, player_a_id, player_b_id
      ),
      revert_a AS (
        UPDATE player_profiles SET
          total_matches = total_matches - 1,
          total_wins = total_wins - CASE WHEN previous.winner_id = player_profiles.id THEN 1 ELSE 0 END,
          points = points - CASE WHEN previous.winner_id = player_profiles.id THEN 10 ELSE 0 END,
          updated_at = NOW()
        FROM previous
        WHERE previous.status = 'completed'
          AND player_profiles.id = previous.player_a_id
      ),
      revert_b AS (
        UPDATE player_profiles SET
          total_matches = total_matches - 1,
          total_wins = total_wins - CASE WHEN previous.winner_id = player_profiles.id THEN 1 ELSE 0 END,
          points = points - CASE WHEN previous.winner_id = player_profiles.id THEN 10 ELSE 0 END,
          updated_at = NOW()
        FROM previous
        WHERE previous.status = 'completed'
          AND player_profiles.id = previous.player_b_id
          AND previous.player_b_id IS DISTINCT FROM previous.player_a_id
      ),
      apply_a AS (
        UPDATE player_profiles SET
          total_matches = total_matches + 1,
          total_wins = total_wins + CASE WHEN updated.winner_id = player_profiles.id THEN 1 ELSE 0 END,
          points = points + CASE WHEN updated.winner_id = player_profiles.id THEN 10 ELSE 0 END,
          updated_at = NOW()
        FROM updated
        WHERE updated.status = 'completed'
          AND player_profiles.id = updated.player_a_id
      )
      UPDATE player_profiles SET
        total_matches = total_matches + 1,
        total_wins = total_wins + CASE WHEN updated.winner_id = player_profiles.id THEN 1 ELSE 0 END,
        points = points + CASE WHEN updated.winner_id = player_profiles.id THEN 10 ELSE 0 END,
        updated_at = NOW()
      FROM updated
      WHERE updated.status = 'completed'
        AND player_profiles.id = updated.player_b_id
        AND updated.player_b_id IS DISTINCT FROM updated.player_a_id;
    `,
  });
}

export default updateMatchResult;
