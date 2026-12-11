import { action } from '@arena/firebase-data';

// Approves or rejects a pending manual UPI deposit. Approving credits the
// player's wallet (status becomes 'approved', which loadWalletBalance already
// sums for deposits) and notifies them; rejecting notifies them with no
// credit. Mirrors reviewWalletRequest's guard/notification pattern.
function reviewDepositRequest() {
  return action('reviewDepositRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE wallet_transactions SET
          status = {{params.status}},
          reviewed_by = {{ user.email }},
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND type = 'deposit'
          AND deposit_method = 'manual_upi'
          AND status = 'pending'
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING player_id, amount, status, upi_id
      )
      INSERT INTO notifications (player_id, title, message, type)
      SELECT
        player_id,
        CASE WHEN status = 'approved' THEN 'Deposit approved' ELSE 'Deposit rejected' END,
        CASE
          WHEN status = 'approved'
            THEN 'Your deposit of ' || amount || ' via ' || COALESCE(upi_id, 'UPI') || ' has been approved and credited to your wallet.'
          ELSE 'Your deposit of ' || amount || ' could not be verified and was rejected. Contact support if you believe this is an error.'
        END,
        CASE WHEN status = 'approved' THEN 'success' ELSE 'warning' END
      FROM updated;
    `,
  });
}

export default reviewDepositRequest;
