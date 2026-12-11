import { action } from '@arena/firebase-data';

function loadSocialLinks() {
  return action('loadSocialLinks', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM social_links
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadSocialLinks;
