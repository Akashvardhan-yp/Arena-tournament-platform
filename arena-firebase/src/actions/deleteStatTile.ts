import { action } from '@arena/firebase-data';

function deleteStatTile() {
  return action('deleteStatTile', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM stat_tiles WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteStatTile;
