import { action } from '@arena/firebase-data';

function loadPartnerProgram() {
  return action('loadPartnerProgram', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM partner_program ORDER BY id ASC LIMIT 1;
    `,
  });
}

export default loadPartnerProgram;
