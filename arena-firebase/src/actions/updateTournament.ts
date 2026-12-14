import { action } from '@arena/firebase-data';

function updateTournament() {
  return action('updateTournament', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH prev AS (
        SELECT status, room_id, room_password FROM tournaments WHERE id = {{params.id}}::int
      ),
      updated AS (
        UPDATE tournaments SET
          game_id = {{params.gameId}}::int,
          title = {{params.title}},
          mode_id = {{params.modeId}}::int,
          status = {{params.status}},
          category = COALESCE(NULLIF({{params.category}}, ''), 'regular'),
          entry_fee = {{params.entryFee}}::numeric,
          prize_pool = {{params.prizePool}}::numeric,
          max_participants = {{params.maxParticipants}}::int,
          rules = {{params.rules}},
          banner_url = {{params.bannerUrl}},
          start_time = {{params.startTime}}::timestamptz,
          end_time = {{params.endTime}}::timestamptz,
          is_featured = {{params.isFeatured}}::boolean,
          is_sunday_special = {{params.isSundaySpecial}}::boolean,
          entry_coins = {{params.entryCoins}}::int,
          arena_pass_eligible = {{params.arenaPassEligible}}::boolean,
          arena_pass_early_access = {{params.arenaPassEarlyAccess}}::boolean,
          room_id = NULLIF({{params.roomId}}, ''),
          room_password = NULLIF({{params.roomPassword}}, ''),
          updated_at = NOW()
        FROM prev
        WHERE tournaments.id = {{params.id}}::int
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING tournaments.id, tournaments.title, tournaments.entry_fee, tournaments.room_id, tournaments.room_password, prev.status AS prev_status, prev.room_id AS prev_room_id, prev.room_password AS prev_room_password
      ),
      refunds AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note, tournament_id)
        SELECT r.player_id, 'refund', updated.entry_fee, 'approved',
          'Refund for cancelled tournament: ' || updated.title, updated.id
        FROM updated
        JOIN registrations r ON r.tournament_id = updated.id
        WHERE {{params.status}} = 'cancelled'
          AND updated.prev_status <> 'cancelled'
          AND updated.entry_fee > 0
          AND NOT EXISTS (
            SELECT 1 FROM wallet_transactions wt
            WHERE wt.tournament_id = updated.id AND wt.player_id = r.player_id AND wt.type = 'refund'
          )
        RETURNING player_id
      ),
      cancel_notifications AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT refunds.player_id, 'Tournament cancelled - refund issued',
          'The tournament was cancelled and your entry fee has been refunded to your wallet.', 'info'
        FROM refunds
        RETURNING player_id
      )
      INSERT INTO notifications (player_id, title, message, type)
      SELECT r.player_id, 'Room details ready',
        'The match room ID and password for "' || updated.title || '" are now available. Open the tournament to view and copy them.', 'info'
      FROM updated
      JOIN registrations r ON r.tournament_id = updated.id
      WHERE updated.room_id IS NOT NULL
        AND updated.room_id <> ''
        AND (updated.room_id IS DISTINCT FROM updated.prev_room_id OR updated.room_password IS DISTINCT FROM updated.prev_room_password);
    `,
  });
}

export default updateTournament;
