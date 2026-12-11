import { action } from '@arena/firebase-data';

function loadStoreProductVariants() {
  return action('loadStoreProductVariants', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM store_product_variants
      WHERE product_id = {{params.productId}}::int
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadStoreProductVariants;
