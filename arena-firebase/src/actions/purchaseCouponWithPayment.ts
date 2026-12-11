import { action } from '@arena/firebase-data';

// UPI/Payment-Gateway coupon checkout, mirroring createDepositRequest:
// - Manual UPI: inserts a PENDING wallet debit + a 'processing' coupon order.
//   An admin must first approve the payment (Admin > Wallet) before
//   fulfilling the coupon with a redeem code.
// - Payment Gateway: instant 'approved' debit, coupon order goes straight to
//   'processing' ready for admin fulfillment.
function purchaseCouponWithPayment() {
  return action('purchaseCouponWithPayment', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH b AS (
        SELECT * FROM coupon_brands
        WHERE id = {{params.brandId}}::int AND is_active = TRUE AND in_stock = TRUE
      ),
      calc AS (
        SELECT
          {{params.faceAmount}}::numeric AS face_amount,
          b.discount_percent,
          ROUND({{params.faceAmount}}::numeric * (1 - b.discount_percent / 100), 2) AS amount_charged
        FROM b
      ),
      can_buy AS (
        SELECT (
          EXISTS (SELECT 1 FROM b)
          AND EXISTS (SELECT 1 FROM calc WHERE face_amount >= (SELECT min_amount FROM b) AND face_amount <= (SELECT max_amount FROM b))
          AND NOT EXISTS (SELECT 1 FROM coupon_orders WHERE client_ref = {{params.clientRef}})
          AND (NOT {{params.isManualUpi}}::boolean OR COALESCE({{params.payerUpiId}}, '') != '')
        ) AS ok
      ),
      charge AS (
        INSERT INTO wallet_transactions (
          player_id, type, amount, status, reference_note, upi_id, payment_gateway_id, deposit_method, payer_upi_id, client_ref
        )
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', (SELECT amount_charged FROM calc),
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'pending' ELSE 'approved' END,
          'Coupon purchase payment',
          {{params.upiId}}, {{params.paymentGatewayId}}::int,
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'manual_upi' ELSE 'gateway' END,
          {{params.payerUpiId}}, {{params.clientRef}} || '_wallet'
        FROM can_buy WHERE can_buy.ok
        RETURNING id, status
      ),
      inserted AS (
        INSERT INTO coupon_orders (
          player_id, brand_id, face_amount, discount_percent, amount_charged, payment_method,
          coins_spent, cash_spent, delivery_email, status, client_ref, wallet_transaction_id
        )
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.brandId}}::int, (SELECT face_amount FROM calc), (SELECT discount_percent FROM calc),
          (SELECT amount_charged FROM calc), 'payment', 0, (SELECT amount_charged FROM calc), {{params.deliveryEmail}}, 'processing',
          {{params.clientRef}}, (SELECT id FROM charge)
        FROM can_buy WHERE can_buy.ok
        RETURNING id, player_id, brand_id, face_amount, amount_charged, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT
          i.player_id,
          CASE WHEN c.status = 'pending' THEN 'Coupon payment submitted' ELSE 'Coupon order placed' END,
          CASE WHEN c.status = 'pending'
            THEN 'Your payment is awaiting admin approval. Your coupon will be prepared once approved.'
            ELSE 'Your payment was successful and your coupon order is being processed.'
          END,
          CASE WHEN c.status = 'pending' THEN 'info' ELSE 'success' END
        FROM inserted i, charge c
        RETURNING id
      )
      SELECT (SELECT ok FROM can_buy) AS success, inserted.*, charge.status AS payment_status
      FROM can_buy LEFT JOIN inserted ON TRUE LEFT JOIN charge ON TRUE;
    `,
  });
}

export default purchaseCouponWithPayment;
