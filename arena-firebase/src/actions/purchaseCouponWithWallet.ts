import { action } from '@arena/firebase-data';

// Wallet-Balance coupon checkout: charges the discounted amount_charged
// straight from the player's wallet balance (approved entry_fee debit) and
// creates a 'processing' coupon order in one shot - no coins involved, no
// pending admin review needed since the balance is already verified funds.
function purchaseCouponWithWallet() {
  return action('purchaseCouponWithWallet', 'SQL', {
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
      wallet_balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      can_buy AS (
        SELECT (
          EXISTS (SELECT 1 FROM b)
          AND EXISTS (SELECT 1 FROM calc WHERE face_amount >= (SELECT min_amount FROM b) AND face_amount <= (SELECT max_amount FROM b))
          AND NOT EXISTS (SELECT 1 FROM coupon_orders WHERE client_ref = {{params.clientRef}})
          AND (SELECT balance FROM wallet_balance) >= (SELECT amount_charged FROM calc)
        ) AS ok
      ),
      charge AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', (SELECT amount_charged FROM calc), 'approved', 'Coupon purchase (wallet balance)'
        FROM can_buy WHERE can_buy.ok
        RETURNING id
      ),
      inserted AS (
        INSERT INTO coupon_orders (
          player_id, brand_id, face_amount, discount_percent, amount_charged, payment_method,
          coins_spent, cash_spent, delivery_email, status, client_ref, wallet_transaction_id
        )
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.brandId}}::int, (SELECT face_amount FROM calc), (SELECT discount_percent FROM calc),
          (SELECT amount_charged FROM calc), 'wallet', 0, (SELECT amount_charged FROM calc), {{params.deliveryEmail}}, 'processing',
          {{params.clientRef}}, (SELECT id FROM charge)
        FROM can_buy WHERE can_buy.ok
        RETURNING id, player_id, brand_id, face_amount, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Coupon order placed', 'Your payment was successful and your coupon order is being processed.', 'success'
        FROM inserted
        RETURNING id
      )
      SELECT (SELECT ok FROM can_buy) AS success, inserted.* FROM can_buy LEFT JOIN inserted ON TRUE;
    `,
  });
}

export default purchaseCouponWithWallet;
