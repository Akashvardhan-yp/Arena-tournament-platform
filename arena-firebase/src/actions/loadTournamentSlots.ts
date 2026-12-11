import { action } from '@arena/firebase-data';

function loadTournamentSlots() {
  return action('loadTournamentSlots', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        r.slot_number,
        r.team_index,
        r.team_slot,
        r.in_game_name,
        r.player_id,
        r.booked_by_player_id,
        r.amount_paid,
        p.username,
        booker.username AS booked_by_username
      FROM registrations r
      JOIN player_profiles p ON p.id = r.player_id
      LEFT JOIN player_profiles booker ON booker.id = r.booked_by_player_id
      WHERE r.tournament_id = {{params.tournamentId}}::int
        AND r.slot_number IS NOT NULL
      UNION ALL
      SELECT
        sl.slot_number,
        NULL AS team_index,
        NULL AS team_slot,
        NULL AS in_game_name,
        NULL AS player_id,
        sl.locked_by_player_id AS booked_by_player_id,
        0 AS amount_paid,
        NULL AS username,
        'locked' AS booked_by_username
      FROM slot_locks sl
      WHERE sl.tournament_id = {{params.tournamentId}}::int
        AND sl.expires_at > NOW();
    `,
  });
}

export default loadTournamentSlots;
