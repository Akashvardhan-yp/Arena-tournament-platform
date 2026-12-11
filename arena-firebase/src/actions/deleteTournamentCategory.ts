import { action } from '@arena/firebase-data';

function deleteTournamentCategory() {
  return action('deleteTournamentCategory', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM tournament_categories WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteTournamentCategory;
