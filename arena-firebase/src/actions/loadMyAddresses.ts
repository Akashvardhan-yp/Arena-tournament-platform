import { action } from '@arena/firebase-data';

function loadMyAddresses() {
  return action('loadMyAddresses', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM store_addresses
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY is_default DESC, created_at DESC;
    `,
  });
}

export default loadMyAddresses;
