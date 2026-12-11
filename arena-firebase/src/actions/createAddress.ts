import { action } from '@arena/firebase-data';

// If this is the player's first address, or isDefault is requested, it clears
// any prior default before inserting the new one as default.
function createAddress() {
  return action('createAddress', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH clear_default AS (
        UPDATE store_addresses SET is_default = FALSE
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND ({{params.isDefault}}::boolean OR NOT EXISTS (SELECT 1 FROM store_addresses WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})))
        RETURNING id
      )
      INSERT INTO store_addresses (
        player_id, full_name, phone, line1, line2, city, state, pincode, is_default
      )
      VALUES (
        (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.fullName}}, {{params.phone}}, {{params.line1}}, {{params.line2}},
        {{params.city}}, {{params.state}}, {{params.pincode}},
        ({{params.isDefault}}::boolean OR NOT EXISTS (SELECT 1 FROM store_addresses WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})))
      )
      RETURNING *;
    `,
  });
}

export default createAddress;
