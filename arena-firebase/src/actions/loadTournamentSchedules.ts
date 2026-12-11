import { action } from '@arena/firebase-data';

function loadTournamentSchedules() {
  return action('loadTournamentSchedules', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        s.*,
        g.name AS game_name,
        gm.name AS mode_name,
        gm.team_size AS team_size
      FROM tournament_schedules s
      JOIN games g ON g.id = s.game_id
      LEFT JOIN game_modes gm ON gm.id = s.mode_id
      ORDER BY s.is_active DESC, s.daily_time ASC;
    `,
  });
}

export default loadTournamentSchedules;
