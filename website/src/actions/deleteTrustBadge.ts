import { action } from '@arena/firebase-data';

function deleteTrustBadge() {
  return action('deleteTrustBadge', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM trust_badges WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteTrustBadge;
