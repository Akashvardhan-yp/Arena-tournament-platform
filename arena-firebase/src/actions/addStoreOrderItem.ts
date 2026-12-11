import { action } from '@arena/firebase-data';

// Records the line item and decrements stock for the specific variant
// (if one was selected) or the base product otherwise, keeping
// out-of-stock flags in sync per-SKU. The unit price is read from the
// database (variant price if a variant is chosen, else product price) and the
// order must belong to the signed-in player, so client-supplied prices and
// foreign order ids are ignored.
function addStoreOrderItem() {
  return action('addStoreOrderItem', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH my_order AS (
        SELECT o.id FROM store_orders o
        JOIN player_profiles p ON p.id = o.player_id
        WHERE o.id = {{params.orderId}}::int AND p.user_email = {{ user.email }}
      ),
      real_price AS (
        SELECT COALESCE(
          (SELECT v.price FROM store_product_variants v
            WHERE v.id = {{params.variantId}}::int AND v.product_id = {{params.productId}}::int),
          (SELECT sp.price FROM store_products sp WHERE sp.id = {{params.productId}}::int)
        ) AS unit_price
      ),
      inserted_item AS (
        INSERT INTO store_order_items (
          order_id, product_id, product_name, product_image_url, unit_price, quantity, line_total,
          variant_id, variant_name, variant_options
        )
        SELECT
          my_order.id, {{params.productId}}::int, {{params.productName}}, {{params.productImageUrl}},
          real_price.unit_price, {{params.quantity}}::int, real_price.unit_price * {{params.quantity}}::int,
          {{params.variantId}}::int, {{params.variantName}}, {{params.variantOptions}}
        FROM my_order, real_price
        WHERE real_price.unit_price IS NOT NULL AND {{params.quantity}}::int > 0
        RETURNING id
      ),
      variant_updated AS (
        UPDATE store_product_variants SET
          stock_quantity = GREATEST(stock_quantity - {{params.quantity}}::int, 0),
          updated_at = NOW()
        WHERE id = {{params.variantId}}::int AND EXISTS (SELECT 1 FROM inserted_item)
        RETURNING id
      ),
      product_updated AS (
        UPDATE store_products SET
          stock_quantity = GREATEST(stock_quantity - {{params.quantity}}::int, 0),
          out_of_stock = (GREATEST(stock_quantity - {{params.quantity}}::int, 0) <= 0),
          updated_at = NOW()
        WHERE id = {{params.productId}}::int AND {{params.variantId}}::int IS NULL
          AND EXISTS (SELECT 1 FROM inserted_item)
        RETURNING id
      )
      SELECT * FROM inserted_item;
    `,
  });
}

export default addStoreOrderItem;
