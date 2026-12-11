import { action } from '@arena/firebase-data';

function updateRecommendedFeature() {
  return action('updateRecommendedFeature', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE recommended_features
      SET label = {{params.label}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateRecommendedFeature;
