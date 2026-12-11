import { action } from '@arena/firebase-data';

// Creates a wallet-to-wallet transfer as a linked pair of rows:
// - sender gets a 'transfer_out' row for (amount + fee), pending, cancellable
//   for 5 hours (TRANSFER_CANCEL_WINDOW_MINUTES)
// - recipient gets a matching 'transfer_in' row for the net amount, pending,
//   and only becomes spendable once the sender's row auto-completes (or the
//   sender cancels, which cancels both rows - see cancelTransferRequest).
// Both rows share transfer_pair_id so they can always be resolved together.
// Server-side re-validates: recipient exists/active/not self, amount rules,
// and that at least MIN_WALLET_BALANCE_AFTER_TRANSFER remains for the sender
// after the amount + real platform fee are deducted.
function createTransferRequest() {
  return action('createTransferRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH sender AS (
        SELECT id FROM player_profiles
        WHERE id = {{params.senderPlayerId}}::int AND user_email = {{ user.email }} AND status = 'active'
      ),
      recipient AS (
        SELECT id, username FROM player_profiles
        WHERE id = {{params.recipientPlayerId}}::int
          AND status = 'active'
          AND LOWER(username) = LOWER({{params.recipientUsername}}::text)
          AND id != {{params.senderPlayerId}}::int
      ),
      wallet_balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status IN ('approved', 'pending') AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
        FROM wallet_transactions
        WHERE player_id = {{params.senderPlayerId}}::int
      ),
      pair AS (
        SELECT nextval(pg_get_serial_sequence('wallet_transactions', 'id')) AS pair_id
      ),
      outgoing AS (
        INSERT INTO wallet_transactions (
          player_id, type, amount, status, reference_note, counterparty_player_id, transfer_pair_id,
          fee_amount, display_fee_amount, net_amount, cancellable_until
        )
        SELECT
          sender.id, 'transfer_out', {{params.totalDebit}}::numeric, 'pending', {{params.note}},
          recipient.id, pair.pair_id,
          {{params.feeAmount}}::numeric, {{params.displayFeeAmount}}::numeric, {{params.netAmount}}::numeric,
          NOW() + INTERVAL '300 minutes'
        FROM sender, recipient, wallet_balance, pair
        WHERE {{params.amount}}::numeric >= 10
          AND {{params.totalDebit}}::numeric <= (wallet_balance.balance - 1)
        RETURNING id, player_id, counterparty_player_id, transfer_pair_id, amount
      ),
      incoming AS (
        INSERT INTO wallet_transactions (
          player_id, type, amount, status, reference_note, counterparty_player_id, transfer_pair_id,
          net_amount, cancellable_until
        )
        SELECT
          outgoing.counterparty_player_id, 'transfer_in', {{params.netAmount}}::numeric, 'pending', {{params.note}},
          outgoing.player_id, outgoing.transfer_pair_id,
          {{params.netAmount}}::numeric, NOW() + INTERVAL '300 minutes'
        FROM outgoing
        RETURNING id, player_id, counterparty_player_id
      ),
      notified_sender AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Transfer sent',
          'You sent ' || {{params.amount}}::numeric || ' to ' || {{params.recipientUsername}}::text ||
            '. It will complete in 5 hours unless you cancel it before then.',
          'info'
        FROM outgoing
        RETURNING id
      ),
      notified_recipient AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Transfer incoming',
          'You are about to receive ' || {{params.netAmount}}::numeric ||
            ' from another player. It will land in your wallet in 5 hours unless the sender cancels it.',
          'info'
        FROM incoming
        RETURNING id
      )
      SELECT * FROM outgoing;
    `,
  });
}

export default createTransferRequest;
