import { action } from '@arena/firebase-data';

// UPI/Gateway checkout path for store orders, mirroring createDepositRequest:
// manual UPI stays 'pending' until admin approval, gateway is instantly
// 'approved'. The store order itself is created either way and progresses
// through the normal shipping states once payment clears.
function createStoreOrderWithPayment() {
  return action('createStoreOrderWithPayment', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH can_pay AS (
        SELECT (
          EXISTS (SELECT 1 FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND user_email = {{ user.email }} AND status = 'active')
          AND ({{params.addressId}}::int IS NULL OR EXISTS (SELECT 1 FROM store_addresses WHERE id = {{params.addressId}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})))
          AND {{params.totalAmount}}::numeric > 0
          AND {{params.totalAmount}}::numeric = (
            SELECT COALESCE(SUM(COALESCE(v.price, sp.price) * c.quantity), 0)
            FROM unnest(
              {{params.productIds}}::int[],
              {{params.variantIds}}::int[],
              {{params.quantities}}::int[]
            ) AS c(product_id, variant_id, quantity)
            JOIN store_products sp ON sp.id = c.product_id
            LEFT JOIN store_product_variants v ON v.id = c.variant_id AND v.product_id = c.product_id
          )
          AND NOT EXISTS (SELECT 1 FROM store_orders WHERE client_ref = {{params.clientRef}})
          AND (NOT {{params.isManualUpi}}::boolean OR COALESCE({{params.payerUpiId}}, '') != '')
        ) AS ok
      ),
      charge AS (
        INSERT INTO wallet_transactions (
          player_id, type, amount, status, reference_note, upi_id, payment_gateway_id, deposit_method, payer_upi_id, client_ref
        )
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', {{params.totalAmount}}::numeric,
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'pending' ELSE 'approved' END,
          'Store order payment',
          {{params.upiId}}, {{params.paymentGatewayId}}::int,
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'manual_upi' ELSE 'gateway' END,
          {{params.payerUpiId}}, {{params.clientRef}} || '_wallet'
        FROM can_pay WHERE can_pay.ok
        RETURNING id, status
      ),
      inserted AS (
        INSERT INTO store_orders (
          player_id, address_id, status, payment_method, subtotal, total_amount, client_ref, wallet_transaction_id,
          shipping_full_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_pincode
        )
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.addressId}}::int, 'processing', 'payment',
          {{params.subtotal}}::numeric, {{params.totalAmount}}::numeric, {{params.clientRef}}, (SELECT id FROM charge),
          {{params.shippingFullName}}, {{params.shippingPhone}}, {{params.shippingLine1}}, {{params.shippingLine2}},
          {{params.shippingCity}}, {{params.shippingState}}, {{params.shippingPincode}}
        FROM can_pay WHERE can_pay.ok
        RETURNING id, player_id, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT
          i.player_id,
          CASE WHEN c.status = 'pending' THEN 'Order payment submitted' ELSE 'Order placed' END,
          CASE WHEN c.status = 'pending'
            THEN 'Your payment is awaiting admin approval. Your order will ship once approved.'
            ELSE 'Your payment was successful and your store order is now processing.'
          END,
          CASE WHEN c.status = 'pending' THEN 'info' ELSE 'success' END
        FROM inserted i, charge c
        RETURNING id
      )
      SELECT (SELECT ok FROM can_pay) AS success, inserted.*, charge.status AS payment_status
      FROM can_pay LEFT JOIN inserted ON TRUE LEFT JOIN charge ON TRUE;
    `,
  });
}

export default createStoreOrderWithPayment;
