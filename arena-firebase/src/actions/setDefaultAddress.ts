import { action } from '@arena/firebase-data';

function setDefaultAddress() {
  return action('setDefaultAddress', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH clear AS (
        UPDATE store_addresses SET is_default = FALSE
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        RETURNING id
      )
      UPDATE store_addresses SET is_default = TRUE
      WHERE id = {{params.id}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default setDefaultAddress;
