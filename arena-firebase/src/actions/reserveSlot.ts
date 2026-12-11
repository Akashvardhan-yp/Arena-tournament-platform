import { action } from '@arena/firebase-data';

// Admin-only: reserves a single open slot in a free/Sunday Special tournament
// using the dedicated system placeholder player, so it disappears from the
// pool of slots real players can pick without any payment or refund entries.
// Skips silently if the slot is already taken (registration already exists).
function reserveSlot() {
  return action('reserveSlot', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH reserved_player AS (
        SELECT id FROM player_profiles WHERE user_email = 'system-reserved@arenaleague.internal'
      )
      INSERT INTO registrations (tournament_id, player_id, slot_number, team_index, team_slot, in_game_name, booked_by_player_id, amount_paid)
      SELECT
        {{params.tournamentId}}::int,
        reserved_player.id,
        {{params.slotNumber}}::int,
        {{params.teamIndex}}::int,
        {{params.teamSlot}},
        'Reserved',
        reserved_player.id,
        0
      FROM reserved_player
      WHERE NOT EXISTS (
        SELECT 1 FROM registrations
        WHERE tournament_id = {{params.tournamentId}}::int AND slot_number = {{params.slotNumber}}::int
      );
    `,
  });
}

export default reserveSlot;
