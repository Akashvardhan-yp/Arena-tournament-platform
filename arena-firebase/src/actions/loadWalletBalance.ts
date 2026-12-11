import { action } from '@arena/firebase-data';

function loadWalletBalance() {
  return action('loadWalletBalance', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
        - COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
      FROM wallet_transactions
      WHERE player_id IN (
        SELECT p.id FROM player_profiles p
        WHERE p.id = {{params.playerId}}::int AND p.user_email = {{ user.email }}
      );
    `,
  });
}

export default loadWalletBalance;
