import { action } from '@arena/firebase-data';

function updateGameMode() {
  return action('updateGameMode', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE game_modes SET
        game_id = {{params.gameId}}::int,
        name = {{params.name}},
        icon_url = {{params.iconUrl}},
        team_size = {{params.teamSize}}::int,
        sort_order = {{params.sortOrder}}::int,
        is_active = {{params.isActive}}::boolean,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateGameMode;
