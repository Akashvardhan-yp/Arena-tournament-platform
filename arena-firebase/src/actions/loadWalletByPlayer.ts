import { action } from '@arena/firebase-data';

function loadWalletByPlayer() {
  return action('loadWalletByPlayer', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT wt.*, cp.username AS counterparty_username
      FROM wallet_transactions wt
      LEFT JOIN player_profiles cp ON cp.id = wt.counterparty_player_id
      WHERE wt.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND wt.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY wt.created_at DESC
      LIMIT 500;
    `,
  });
}

export default loadWalletByPlayer;
