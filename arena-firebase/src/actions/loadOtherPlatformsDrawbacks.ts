import { action } from '@arena/firebase-data';

function loadOtherPlatformsDrawbacks() {
  return action('loadOtherPlatformsDrawbacks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM other_platforms_drawbacks
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadOtherPlatformsDrawbacks;
