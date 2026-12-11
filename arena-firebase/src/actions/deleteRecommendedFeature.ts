import { action } from '@arena/firebase-data';

function deleteRecommendedFeature() {
  return action('deleteRecommendedFeature', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM recommended_features WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteRecommendedFeature;
