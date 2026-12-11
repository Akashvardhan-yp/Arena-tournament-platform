import { action } from '@arena/firebase-data';

// Queue of manual UPI deposit submissions awaiting admin review, alongside
// the existing withdrawal approval workflow (loadAllWalletRequests).
function loadPendingDeposits() {
  return action('loadPendingDeposits', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT w.*, p.username, p.user_email
      FROM wallet_transactions w
      JOIN player_profiles p ON p.id = w.player_id
      WHERE w.type = 'deposit'
        AND w.deposit_method = 'manual_upi'
        AND (COALESCE({{params.status}}, '') = '' OR w.status = {{params.status}})
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY w.created_at DESC
      LIMIT 300;
    `,
  });
}

export default loadPendingDeposits;
