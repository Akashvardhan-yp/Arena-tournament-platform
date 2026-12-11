import { action } from '@arena/firebase-data';

function loadRecommendedFeatures() {
  return action('loadRecommendedFeatures', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM recommended_features
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadRecommendedFeatures;
