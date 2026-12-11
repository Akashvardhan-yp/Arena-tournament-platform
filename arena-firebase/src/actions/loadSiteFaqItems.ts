import { action } from '@arena/firebase-data';

function loadSiteFaqItems() {
  return action('loadSiteFaqItems', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM faq_items
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadSiteFaqItems;
