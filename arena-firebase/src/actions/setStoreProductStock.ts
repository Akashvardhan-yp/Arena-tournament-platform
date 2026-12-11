import { action } from '@arena/firebase-data';

function setStoreProductStock() {
  return action('setStoreProductStock', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE store_products SET out_of_stock = {{params.outOfStock}}::boolean, updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default setStoreProductStock;
