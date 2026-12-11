import { action } from '@arena/firebase-data';

function createGameMode() {
  return action('createGameMode', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
      SELECT {{params.gameId}}::int, {{params.name}}, {{params.iconUrl}}, {{params.teamSize}}::int, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createGameMode;
