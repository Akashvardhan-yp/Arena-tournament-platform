import { action } from '@arena/firebase-data';

function loadStoreProducts() {
  return action('loadStoreProducts', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT sp.*, sc.name AS category_name, sc.slug AS category_slug,
        COALESCE(
          json_agg(
            json_build_object(
              'id', spv.id,
              'product_id', spv.product_id,
              'name', spv.name,
              'options', spv.options,
              'price', spv.price,
              'stock_quantity', spv.stock_quantity,
              'is_active', spv.is_active,
              'sort_order', spv.sort_order
            ) ORDER BY spv.sort_order, spv.id
          ) FILTER (WHERE spv.id IS NOT NULL AND spv.is_active = TRUE), '[]'
        ) AS variants
      FROM store_products sp
      LEFT JOIN store_categories sc ON sc.id = sp.category_id
      LEFT JOIN store_product_variants spv ON spv.product_id = sp.id
      WHERE ({{params.categoryId}}::int IS NULL OR sp.category_id = {{params.categoryId}}::int)
        AND ({{params.onlyActive}}::boolean IS NOT TRUE OR sp.is_active = TRUE)
      GROUP BY sp.id, sc.name, sc.slug
      ORDER BY sp.sort_order ASC, sp.id ASC;
    `,
  });
}

export default loadStoreProducts;
