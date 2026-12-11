import { action } from '@arena/firebase-data';

function loadMyStoreOrders() {
  return action('loadMyStoreOrders', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        so.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', soi.id,
              'productId', soi.product_id,
              'productName', soi.product_name,
              'productImageUrl', soi.product_image_url,
              'unitPrice', soi.unit_price,
              'quantity', soi.quantity,
              'lineTotal', soi.line_total,
              'variantId', soi.variant_id,
              'variantName', soi.variant_name,
              'variantOptions', soi.variant_options
            ) ORDER BY soi.id
          ) FILTER (WHERE soi.id IS NOT NULL), '[]'
        ) AS items
      FROM store_orders so
      LEFT JOIN store_order_items soi ON soi.order_id = so.id
      WHERE so.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      GROUP BY so.id
      ORDER BY so.created_at DESC;
    `,
  });
}

export default loadMyStoreOrders;
