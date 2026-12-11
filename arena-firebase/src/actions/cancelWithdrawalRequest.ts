import { action } from '@arena/firebase-data';

// Cancels a player's own pending withdrawal request, but only while it is
// still inside the 2h30m cancellable window (cancellable_until) and hasn't
// already been actioned by an admin.
function cancelWithdrawalRequest() {
  return action('cancelWithdrawalRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE wallet_transactions
      SET status = 'cancelled', cancelled_at = NOW()
      WHERE id = {{params.transactionId}}::int
        AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND type = 'withdrawal'
        AND status = 'pending'
        AND cancellable_until > NOW()
      RETURNING *;
    `,
  });
}

export default cancelWithdrawalRequest;
