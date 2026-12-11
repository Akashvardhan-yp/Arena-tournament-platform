import { action } from '@arena/firebase-data';

// Publishes a new Platform Terms version: deactivates the current active
// version and inserts the new content as the active one, in one statement.
function publishPlatformTerms() {
  return action('publishPlatformTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      deactivated AS (
        UPDATE platform_terms SET is_active = FALSE
        WHERE is_active = TRUE AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      next_version AS (
        SELECT COALESCE(MAX(version), 0) + 1 AS v FROM platform_terms
      )
      INSERT INTO platform_terms (version, content, is_active, created_by)
      SELECT (SELECT v FROM next_version), {{params.content}}, TRUE, {{ user.email }}
      FROM guard WHERE guard.ok = 1
      RETURNING *;
    `,
  });
}

export default publishPlatformTerms;
