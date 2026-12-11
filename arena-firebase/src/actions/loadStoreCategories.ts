import { action } from '@uibakery/data';

function loadStoreCategories() {
  return action('loadStoreCategories', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM store_categories
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadStoreCategories;
