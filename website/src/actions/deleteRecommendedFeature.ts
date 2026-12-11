import { action } from '@arena/firebase-data';

function deleteRecommendedFeature() {
  return action('deleteRecommendedFeature', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM recommended_features WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteRecommendedFeature;
