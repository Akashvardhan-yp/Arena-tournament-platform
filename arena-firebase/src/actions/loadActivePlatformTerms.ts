import { action } from '@arena/firebase-data';

// Currently published general Platform Terms / responsible-play disclosure,
// shown from the Profile and Wallet pages.
function loadActivePlatformTerms() {
  return action('loadActivePlatformTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT id, version, content, is_active, created_at
      FROM platform_terms
      WHERE is_active = TRUE
      LIMIT 1;
    `,
  });
}

export default loadActivePlatformTerms;
