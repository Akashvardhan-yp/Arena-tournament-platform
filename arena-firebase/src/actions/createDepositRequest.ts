import { action } from '@arena/firebase-data';

// Handles both deposit modes in one action:
// - isManualUpi = true  -> Manual UPI Approval: inserts a PENDING deposit
//   with the payer's UTR number, no instant credit. Admin approval credits
//   the wallet separately (see reviewDepositRequest).
// - isManualUpi = false -> Payment Gateway: unchanged automated instant-credit
//   flow (status 'approved' immediately), same as before this feature.
// Every deposit carries the real 0.52% platform fee (fee_amount/net_amount)
// alongside the 0.5% fee shown to players (display_fee_amount) - both are
// pre-computed client-side with the shared walletRules helpers and passed in.
function createDepositRequest() {
  return action('createDepositRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH inserted AS (
        INSERT INTO wallet_transactions (
          player_id, type, amount, status, reference_note, upi_id, payment_gateway_id,
          reviewed_by, client_ref, deposit_method, payer_upi_id, utr_number,
          fee_amount, display_fee_amount, net_amount, session_expires_at
        )
        SELECT
          p.id,
          'deposit',
          {{params.amount}}::numeric,
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'pending' ELSE 'approved' END,
          {{params.referenceNote}},
          {{params.upiId}},
          {{params.paymentGatewayId}}::int,
          CASE WHEN {{params.isManualUpi}}::boolean THEN NULL ELSE 'system:auto-deposit' END,
          {{params.clientRef}},
          CASE WHEN {{params.isManualUpi}}::boolean THEN 'manual_upi' ELSE 'gateway' END,
          CASE WHEN {{params.isManualUpi}}::boolean THEN {{params.payerUpiId}} ELSE NULL END,
          CASE WHEN {{params.isManualUpi}}::boolean THEN {{params.utrNumber}} ELSE NULL END,
          {{params.feeAmount}}::numeric,
          {{params.displayFeeAmount}}::numeric,
          {{params.netAmount}}::numeric,
          {{params.sessionExpiresAt}}::timestamptz
        FROM player_profiles p
        WHERE p.id = {{params.playerId}}::int
          AND p.user_email = {{ user.email }}
          AND {{params.amount}}::numeric >= 51
          AND {{params.amount}}::numeric <= 200000
          AND (NOT {{params.isManualUpi}}::boolean OR COALESCE({{params.payerUpiId}}, '') != '')
          AND (NOT {{params.isManualUpi}}::boolean OR COALESCE({{params.utrNumber}}, '') != '')
          AND NOT EXISTS (
            SELECT 1 FROM wallet_transactions
            WHERE client_ref = {{params.clientRef}}
          )
        RETURNING id, player_id, amount, upi_id, status
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT
          player_id,
          CASE WHEN status = 'pending' THEN 'Deposit submitted' ELSE 'Deposit successful' END,
          CASE
            WHEN status = 'pending'
              THEN 'Your deposit of ' || amount || ' has been submitted and is awaiting admin approval.'
            ELSE 'Your deposit of ' || amount || ' via ' || upi_id || ' has been credited to your wallet.'
          END,
          CASE WHEN status = 'pending' THEN 'info' ELSE 'success' END
        FROM inserted
        RETURNING id
      )
      SELECT * FROM inserted;
    `,
  });
}

export default createDepositRequest;
