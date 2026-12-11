import { action } from '@arena/firebase-data';

// Lazily completes any wallet-to-wallet transfer pair whose 5-hour
// cancellable window has passed: both the sender's transfer_out row and the
// recipient's transfer_in row flip from 'pending' to 'approved' together,
// and both players are notified. Safe to call opportunistically (e.g. on
// Wallet page load) since it only ever touches rows that are already due.
function completeDueTransfers() {
  return action('completeDueTransfers', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH due AS (
        SELECT transfer_pair_id
        FROM wallet_transactions
        WHERE type = 'transfer_out' AND status = 'pending' AND cancellable_until <= NOW()
      ),
      completed AS (
        UPDATE wallet_transactions
        SET status = 'approved', updated_at = NOW()
        WHERE transfer_pair_id IN (SELECT transfer_pair_id FROM due)
          AND type IN ('transfer_out', 'transfer_in')
          AND status = 'pending'
        RETURNING id, player_id, type, amount, counterparty_player_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id,
          CASE WHEN type = 'transfer_out' THEN 'Transfer completed' ELSE 'Transfer received' END,
          CASE
            WHEN type = 'transfer_out' THEN 'Your transfer of ' || amount || ' has completed.'
            ELSE 'You received ' || amount || ' from another player.'
          END,
          'success'
        FROM completed
        RETURNING id
      )
      SELECT * FROM completed;
    `,
  });
}

export default completeDueTransfers;
