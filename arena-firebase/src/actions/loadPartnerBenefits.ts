import { action } from '@arena/firebase-data';

function loadPartnerBenefits() {
  return action('loadPartnerBenefits', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM partner_benefits
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadPartnerBenefits;
