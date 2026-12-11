import { action } from '@arena/firebase-data';

// Admin history of Platform Terms versions, newest first.
function loadAllPlatformTerms() {
  return action('loadAllPlatformTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM platform_terms
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY version DESC;
    `,
  });
}

export default loadAllPlatformTerms;
