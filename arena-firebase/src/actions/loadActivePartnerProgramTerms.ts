import { action } from '@arena/firebase-data';

function loadActivePartnerProgramTerms() {
  return action('loadActivePartnerProgramTerms', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT id, version, content, is_active, created_at
      FROM partner_program_terms
      WHERE is_active = TRUE
      LIMIT 1;
    `,
  });
}

export default loadActivePartnerProgramTerms;
