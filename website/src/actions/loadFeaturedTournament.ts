import { action } from '@arena/firebase-data';

function loadFeaturedTournament() {
  return action('loadFeaturedTournament', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM featured_tournament ORDER BY id ASC LIMIT 1;
    `,
  });
}

export default loadFeaturedTournament;
