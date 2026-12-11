import { action } from '@uibakery/data';

function deleteTournamentCategory() {
  return action('deleteTournamentCategory', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM tournament_categories WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteTournamentCategory;
