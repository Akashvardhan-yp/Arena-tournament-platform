import { action } from '@arena/firebase-data';

function markCouponOrderFailed() {
  return action('markCouponOrderFailed', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE coupon_orders SET status = 'failed', updated_at = NOW()
        WHERE id = {{params.id}}::int AND status = 'processing'
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING id, player_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Coupon order failed', 'Your coupon order could not be fulfilled. Please contact support for a refund.', 'error'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default markCouponOrderFailed;
