import { action } from '@arena/firebase-data';

// Atomically charges ₹1 from wallet balance plus the brand's required quest
// coins for the chosen face amount, then creates a "processing" coupon order.
// Mirrors confirmFreeSlotBooking's cash+coins pattern. Fails silently (no
// rows returned) if the brand is inactive/out of stock, the amount is outside
// the brand's allowed range, or the player lacks sufficient wallet/coin
// balance - the client checks `success` in the result.
function purchaseCouponWithCoins() {
  return action('purchaseCouponWithCoins', 'SQL', {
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
          ROUND({{params.faceAmount}}::numeric * (b.coins_per_ten_rupees::numeric / 10))::int AS coins_required,
          1::numeric AS cash_required
        FROM b
      ),
      coin_balance AS (
        SELECT COALESCE(SUM(amount), 0)::int AS balance FROM coin_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND (amount < 0 OR expires_at IS NULL OR expires_at > NOW())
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
          AND (SELECT balance FROM coin_balance) >= (SELECT coins_required FROM calc)
          AND (SELECT balance FROM wallet_balance) >= (SELECT cash_required FROM calc)
        ) AS ok
      ),
      spend_coins AS (
        INSERT INTO coin_transactions (player_id, type, amount, reference_note)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_spend', -(SELECT coins_required FROM calc), 'Coupon purchase'
        FROM can_buy WHERE can_buy.ok
        RETURNING id
      ),
      spend_cash AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', (SELECT cash_required FROM calc), 'approved', 'Coupon purchase (₹1 + coins)'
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
          (SELECT cash_required FROM calc), 'coins_wallet',
          (SELECT coins_required FROM calc), (SELECT cash_required FROM calc), {{params.deliveryEmail}}, 'processing',
          {{params.clientRef}}, (SELECT id FROM spend_cash)
        FROM can_buy WHERE can_buy.ok
        RETURNING id, player_id, brand_id, face_amount, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Coupon order placed', 'Your coupon order is being processed. We will notify you once the code is ready.', 'info'
        FROM inserted
        RETURNING id
      )
      SELECT (SELECT ok FROM can_buy) AS success, inserted.* FROM can_buy LEFT JOIN inserted ON TRUE;
    `,
  });
}

export default purchaseCouponWithCoins;
