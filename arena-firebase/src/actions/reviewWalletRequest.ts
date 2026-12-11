import { action } from '@arena/firebase-data';

function reviewWalletRequest() {
  return action('reviewWalletRequest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE wallet_transactions SET
          status = {{params.status}},
          reviewed_by = {{ user.email }},
          redeem_code = COALESCE({{params.redeemCode}}, redeem_code),
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND status = 'pending'
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING player_id, type, amount, status, payout_method, gmail
      )
      INSERT INTO notifications (player_id, title, message, type)
      SELECT
        updated.player_id,
        CASE WHEN updated.status = 'approved' THEN 'Wallet request approved' ELSE 'Wallet request rejected' END,
        CASE
          WHEN updated.status = 'approved' AND updated.type = 'withdrawal' AND updated.payout_method = 'redeem_code'
            THEN 'Your Google Play redeem code has been sent to ' || COALESCE(updated.gmail, 'your email') || '.'
          WHEN updated.status = 'approved'
            THEN 'Your ' || updated.type || ' request for ' || updated.amount || ' has been approved.'
          ELSE 'Your ' || updated.type || ' request for ' || updated.amount || ' has been rejected.'
        END,
        CASE WHEN updated.status = 'approved' THEN 'success' ELSE 'warning' END
      FROM updated;
    `,
  });
}

export default reviewWalletRequest;
