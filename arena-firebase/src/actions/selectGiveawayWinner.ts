import { action } from '@arena/firebase-data';

function selectGiveawayWinner() {
  return action('selectGiveawayWinner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE giveaways
        SET status = 'ended', winner_player_id = {{params.winnerPlayerId}}::int, announced_at = NOW(), updated_at = NOW()
        WHERE id = {{params.id}}::int
        RETURNING id, title, winner_player_id
      ),
      winner_notice AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT updated.winner_player_id, 'You won a giveaway!',
          'Congratulations! You have been selected as the winner of "' || updated.title || '".', 'success'
        FROM updated
        RETURNING player_id
      ),
      other_entrants AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT ge.player_id, 'Giveaway winner announced',
          'The giveaway "' || updated.title || '" has ended. Check out the winner!', 'info'
        FROM giveaway_entries ge
        JOIN updated ON updated.id = ge.giveaway_id
        WHERE ge.player_id <> updated.winner_player_id
        RETURNING player_id
      )
      SELECT id, title, winner_player_id FROM updated;
    `,
  });
}

export default selectGiveawayWinner;
