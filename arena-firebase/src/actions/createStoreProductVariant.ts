import { action } from '@arena/firebase-data';

function createStoreProductVariant() {
  return action('createStoreProductVariant', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO store_product_variants (product_id, name, options, price, stock_quantity, is_active, sort_order)
      SELECT {{params.productId}}::int, {{params.name}}, {{params.options}}, {{params.price}}::numeric,
        {{params.stockQuantity}}::int, {{params.isActive}}::boolean, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      RETURNING *;
    `,
  });
}

export default createStoreProductVariant;
