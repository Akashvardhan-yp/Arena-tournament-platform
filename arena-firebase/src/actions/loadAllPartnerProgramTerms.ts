import { action } from '@arena/firebase-data';

// Admin history of Partner Program Terms versions, newest first.
function loadAllPartnerProgramTerms() {
  return action('loadAllPartnerProgramTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM partner_program_terms
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY version DESC;
    `,
  });
}

export default loadAllPartnerProgramTerms;
