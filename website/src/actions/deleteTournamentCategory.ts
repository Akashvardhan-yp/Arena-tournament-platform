import { action } from '@arena/firebase-data';

function deleteTournamentCategory() {
  return action('deleteTournamentCategory', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM tournament_categories WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteTournamentCategory;
