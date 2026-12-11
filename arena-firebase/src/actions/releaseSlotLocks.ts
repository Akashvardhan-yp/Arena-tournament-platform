import { action } from '@arena/firebase-data';

function releaseSlotLocks() {
  return action('releaseSlotLocks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM slot_locks
      WHERE tournament_id = {{params.tournamentId}}::int
        AND locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND (COALESCE({{params.slotNumbers}}::int[], '{}') = '{}' OR slot_number = ANY({{params.slotNumbers}}::int[]));
    `,
  });
}

export default releaseSlotLocks;
