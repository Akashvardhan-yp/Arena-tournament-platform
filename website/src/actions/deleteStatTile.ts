import { action } from '@arena/firebase-data';

function deleteStatTile() {
  return action('deleteStatTile', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM stat_tiles WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteStatTile;
