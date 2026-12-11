import { action } from '@uibakery/data';

function loadPartnerProgram() {
  return action('loadPartnerProgram', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM partner_program ORDER BY id ASC LIMIT 1;
    `,
  });
}

export default loadPartnerProgram;
