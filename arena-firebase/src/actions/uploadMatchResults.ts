import { action } from '@arena/firebase-data';

// Saves per-player rank + kills for a match, and auto-calculates each
// player's payout as (kills * per_kill_amount) + rank_prize_amount.
// If a slot was booked by another player (registrations.booked_by_player_id
// - e.g. a friend added on a multi-slot booking), that player's payout is
// combined and routed into the BOOKING player's wallet instead of the slot
// occupant's, matching multi-slot bookings sharing one payer wallet.
function uploadMatchResults() {
  return action('uploadMatchResults', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH admin_check AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      cleared AS (
        DELETE FROM match_results WHERE match_id = {{params.matchId}}::int
          AND (SELECT ok FROM admin_check) = 1
        RETURNING 1
      ),
      raw_entries AS (
        SELECT
          entry.player_id,
          entry.rank_position,
          entry.kills,
          entry.kill_amount,
          entry.rank_prize_amount,
          (entry.kills * entry.kill_amount + entry.rank_prize_amount) AS total_payout
        FROM admin_check, UNNEST(
          ARRAY[{{params.playerIds}}]::int[],
          ARRAY[{{params.rankPositions}}]::int[],
          ARRAY[{{params.kills}}]::int[],
          ARRAY[{{params.killAmounts}}]::numeric[],
          ARRAY[{{params.rankPrizeAmounts}}]::numeric[]
        ) AS entry (player_id, rank_position, kills, kill_amount, rank_prize_amount)
      ),
      resolved AS (
        SELECT
          re.*,
          COALESCE(
            (SELECT r.booked_by_player_id FROM registrations r
              WHERE r.tournament_id = {{params.tournamentId}}::int AND r.player_id = re.player_id
              AND r.booked_by_player_id IS NOT NULL LIMIT 1),
            re.player_id
          ) AS payout_player_id
        FROM raw_entries re
      ),
      inserted AS (
        INSERT INTO match_results (
          match_id, player_id, rank_position, kills, kill_amount, rank_prize_amount, total_payout, payout_player_id
        )
        SELECT
          {{params.matchId}}::int,
          player_id,
          rank_position,
          kills,
          kill_amount,
          rank_prize_amount,
          total_payout,
          payout_player_id
        FROM resolved
        RETURNING player_id, rank_position, payout_player_id, total_payout
      ),
      top_winner AS (
        SELECT player_id FROM inserted WHERE rank_position = 1 LIMIT 1
      ),
      updated_match AS (
        UPDATE matches SET
          winner_id = (SELECT player_id FROM top_winner),
          status = 'completed',
          updated_at = NOW()
        WHERE id = {{params.matchId}}::int
        RETURNING id
      ),
      cleared_prizes AS (
        DELETE FROM wallet_transactions
        WHERE match_id = {{params.matchId}}::int
          AND type = 'prize'
        RETURNING 1
      ),
      combined_payouts AS (
        SELECT payout_player_id, SUM(total_payout) AS total_amount
        FROM inserted
        GROUP BY payout_player_id
        HAVING SUM(total_payout) > 0
      ),
      new_prizes AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note, tournament_id, match_id)
        SELECT
          payout_player_id,
          'prize',
          total_amount,
          'approved',
          'Match winnings',
          {{params.tournamentId}}::int,
          {{params.matchId}}::int
        FROM combined_payouts
        RETURNING 1
      )
      SELECT * FROM inserted;
    `,
  });
}

export default uploadMatchResults;
