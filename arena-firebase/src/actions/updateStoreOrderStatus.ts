import { action } from '@arena/firebase-data';

// Admin progresses an order through processing -> shipped -> delivered, or
// cancels it. Notifies the buyer on each change.
function updateStoreOrderStatus() {
  return action('updateStoreOrderStatus', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE store_orders SET
          status = {{params.status}},
          tracking_number = COALESCE({{params.trackingNumber}}, tracking_number),
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING id, player_id, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Order update', 'Your order status changed to ' || status || '.', 'info'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default updateStoreOrderStatus;
