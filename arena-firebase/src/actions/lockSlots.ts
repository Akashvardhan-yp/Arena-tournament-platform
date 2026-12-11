import { action } from '@arena/firebase-data';

// Attempts to place a temporary hold on one or more slot numbers for a tournament.
// Only the specific slots that are actually free (not taken, not locked by someone
// else) get locked/refreshed - other slots in the same batch are simply skipped, so
// a request never fails as a whole just because one slot in it is unavailable.
// The caller compares the number of returned rows to the number requested to
// detect which slots (if any) could not be locked.
function lockSlots() {
  return action('lockSlots', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH cleanup AS (
        DELETE FROM slot_locks WHERE expires_at <= NOW() RETURNING id
      ),
      wanted AS (
        SELECT DISTINCT unnest({{params.slotNumbers}}::int[]) AS slot_number
      ),
      taken AS (
        SELECT slot_number FROM registrations
        WHERE tournament_id = {{params.tournamentId}}::int AND slot_number = ANY({{params.slotNumbers}}::int[])
      ),
      locked_by_others AS (
        SELECT slot_number FROM slot_locks
        WHERE tournament_id = {{params.tournamentId}}::int
          AND slot_number = ANY({{params.slotNumbers}}::int[])
          AND expires_at > NOW()
          AND locked_by_player_id != (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      available AS (
        SELECT w.slot_number FROM wanted w
        WHERE w.slot_number NOT IN (SELECT slot_number FROM taken)
          AND w.slot_number NOT IN (SELECT slot_number FROM locked_by_others)
      ),
      inserted AS (
        INSERT INTO slot_locks (tournament_id, slot_number, locked_by_player_id, expires_at)
        SELECT {{params.tournamentId}}::int, a.slot_number, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), NOW() + INTERVAL '5 minutes'
        FROM available a
        ON CONFLICT (tournament_id, slot_number)
        DO UPDATE SET
          locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          expires_at = NOW() + INTERVAL '5 minutes'
        WHERE slot_locks.locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) OR slot_locks.expires_at <= NOW()
        RETURNING slot_number
      )
      SELECT slot_number FROM inserted;
    `,
  });
}

export default lockSlots;
