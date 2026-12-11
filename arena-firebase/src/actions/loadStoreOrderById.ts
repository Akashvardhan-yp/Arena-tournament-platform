import { action } from '@arena/firebase-data';

// Full breakdown for the admin order detail screen: customer info,
// shipping address, payment method, itemized products with variants.
function loadStoreOrderById() {
  return action('loadStoreOrderById', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT
        so.*, p.username, p.user_email,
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
      JOIN player_profiles p ON p.id = so.player_id
      LEFT JOIN store_order_items soi ON soi.order_id = so.id
      WHERE so.id = {{params.id}}::int
      GROUP BY so.id, p.username, p.user_email
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadStoreOrderById;
