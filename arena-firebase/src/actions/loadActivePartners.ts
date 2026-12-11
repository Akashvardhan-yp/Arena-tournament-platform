import { action } from '@arena/firebase-data';

function loadActivePartners() {
  return action('loadActivePartners', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM partners
      WHERE is_active = TRUE
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadActivePartners;
