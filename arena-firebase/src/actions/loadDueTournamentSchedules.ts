import { action } from '@arena/firebase-data';

// Returns active schedules that have not yet produced a tournament for
// "today" (client-provided local date). The client loops over these ids and
// calls generateScheduledTournament once per id, so each generation is a
// single, simple, unambiguous insert.
function loadDueTournamentSchedules() {
  return action('loadDueTournamentSchedules', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT s.id, s.reserve_all_slots, s.max_participants, COALESCE(gm.team_size, 1) AS team_size
      FROM tournament_schedules s
      LEFT JOIN game_modes gm ON gm.id = s.mode_id
      WHERE s.is_active = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM tournament_schedule_runs r
          WHERE r.schedule_id = s.id AND r.run_date = {{params.todayDate}}::date
        );
    `,
  });
}

export default loadDueTournamentSchedules;
