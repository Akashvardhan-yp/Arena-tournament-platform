import { action } from '@arena/firebase-data';

// Admin-only: reserves every slot (1..maxParticipants) for a tournament using
// the dedicated system placeholder player. Used right after creating a new
// free/Sunday Special tournament so it opens with zero slots available.
// teamIndex/teamSlot are derived the same way buildTeamGroups() does on the
// client, passed in as parallel arrays so the SQL stays a straightforward insert.
function reserveAllSlots() {
  return action('reserveAllSlots', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH reserved_player AS (
        SELECT id FROM player_profiles WHERE user_email = 'system-reserved@arenaleague.internal'
      ),
      wanted AS (
        SELECT
          unnest({{params.slotNumbers}}::int[]) AS slot_number,
          unnest({{params.teamIndexes}}::int[]) AS team_index,
          unnest({{params.teamSlots}}::text[]) AS team_slot
      )
      INSERT INTO registrations (tournament_id, player_id, slot_number, team_index, team_slot, in_game_name, booked_by_player_id, amount_paid)
      SELECT
        {{params.tournamentId}}::int,
        reserved_player.id,
        wanted.slot_number,
        wanted.team_index,
        wanted.team_slot,
        'Reserved',
        reserved_player.id,
        0
      FROM wanted, reserved_player
      WHERE NOT EXISTS (
        SELECT 1 FROM registrations
        WHERE tournament_id = {{params.tournamentId}}::int AND slot_number = wanted.slot_number
      );
    `,
  });
}

export default reserveAllSlots;
