import { action } from '@arena/firebase-data';

// Admin enters the real redeemable code; flips the order to Delivered and
// notifies the player. Only allowed while the order is still Processing.
function fulfillCouponOrder() {
  return action('fulfillCouponOrder', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE coupon_orders SET
          status = 'delivered',
          redeem_code = {{params.redeemCode}},
          fulfilled_by = {{ user.email }},
          fulfilled_at = NOW(),
          updated_at = NOW()
        WHERE id = {{params.id}}::int AND status = 'processing'
        RETURNING id, player_id, brand_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT u.player_id, 'Coupon code delivered', 'Your coupon code is ready: ' || {{params.redeemCode}}, 'success'
        FROM updated u
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default fulfillCouponOrder;
