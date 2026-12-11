import { action } from '@arena/firebase-data';

function deleteGameMode() {
  return action('deleteGameMode', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `DELETE FROM game_modes WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;`,
  });
}

export default deleteGameMode;
