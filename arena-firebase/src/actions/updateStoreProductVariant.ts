import { action } from '@arena/firebase-data';

function updateStoreProductVariant() {
  return action('updateStoreProductVariant', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE store_product_variants SET
        name = {{params.name}},
        options = {{params.options}},
        price = {{params.price}}::numeric,
        stock_quantity = {{params.stockQuantity}}::int,
        is_active = {{params.isActive}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateStoreProductVariant;
