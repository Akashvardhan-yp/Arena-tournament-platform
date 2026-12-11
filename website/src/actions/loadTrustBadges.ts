import { action } from '@arena/firebase-data';

function loadTrustBadges() {
  return action('loadTrustBadges', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM trust_badges
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadTrustBadges;
