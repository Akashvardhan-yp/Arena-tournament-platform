import { action } from '@arena/firebase-data';

// Publishes a new Partner Program Terms version: deactivates the current
// active version and inserts the new content as the active one. Past
// applicants keep their previously accepted version recorded separately
// on partner_program_applications.terms_version_accepted.
function publishPartnerProgramTerms() {
  return action('publishPartnerProgramTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      deactivated AS (
        UPDATE partner_program_terms SET is_active = FALSE
        WHERE is_active = TRUE AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      next_version AS (
        SELECT COALESCE(MAX(version), 0) + 1 AS v FROM partner_program_terms
      )
      INSERT INTO partner_program_terms (version, content, is_active)
      SELECT (SELECT v FROM next_version), {{params.content}}, TRUE
      FROM guard WHERE guard.ok = 1
      RETURNING *;
    `,
  });
}

export default publishPartnerProgramTerms;
