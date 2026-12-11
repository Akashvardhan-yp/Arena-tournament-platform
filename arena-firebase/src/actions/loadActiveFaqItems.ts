import { action } from '@arena/firebase-data';

function loadActiveFaqItems() {
  return action('loadActiveFaqItems', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM support_faq_items
      WHERE is_active = TRUE
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadActiveFaqItems;
