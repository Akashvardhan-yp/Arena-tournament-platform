import { action } from '@arena/firebase-data';

function insertRecommendedFeature() {
  return action('insertRecommendedFeature', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO recommended_features (label, sort_order, is_active)
      VALUES ({{params.label}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertRecommendedFeature;
