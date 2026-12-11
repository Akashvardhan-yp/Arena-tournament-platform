import { action } from '@arena/firebase-data';

// Cancels a player's own pending transfer (sender-side only) while still
// inside the 5-hour cancellable window, and cancels the linked recipient
// row in the same statement so the pair always resolves together.
function cancelTransferRequest() {
  return action('cancelTransferRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH cancelled_out AS (
        UPDATE wallet_transactions
        SET status = 'cancelled', cancelled_at = NOW()
        WHERE id = {{params.transactionId}}::int
          AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND type = 'transfer_out'
          AND status = 'pending'
          AND cancellable_until > NOW()
        RETURNING transfer_pair_id, counterparty_player_id, amount
      ),
      cancelled_in AS (
        UPDATE wallet_transactions
        SET status = 'cancelled', cancelled_at = NOW()
        WHERE transfer_pair_id = (SELECT transfer_pair_id FROM cancelled_out)
          AND type = 'transfer_in'
          AND status = 'pending'
        RETURNING player_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT cancelled_in.player_id, 'Transfer cancelled',
          'A transfer that was on its way to you was cancelled by the sender.',
          'warning'
        FROM cancelled_out, cancelled_in
        RETURNING id
      )
      SELECT * FROM cancelled_out;
    `,
  });
}

export default cancelTransferRequest;
