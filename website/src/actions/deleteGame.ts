import { action } from '@arena/firebase-data';

function deleteGame() {
  return action('deleteGame', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM games WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteGame;
