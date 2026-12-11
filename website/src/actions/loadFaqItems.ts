import { action } from '@arena/firebase-data';

function loadFaqItems() {
  return action('loadFaqItems', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM faq_items
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadFaqItems;
