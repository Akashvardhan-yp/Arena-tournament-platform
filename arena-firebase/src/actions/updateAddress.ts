import { action } from '@arena/firebase-data';

function updateAddress() {
  return action('updateAddress', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE store_addresses SET
        full_name = {{params.fullName}},
        phone = {{params.phone}},
        line1 = {{params.line1}},
        line2 = {{params.line2}},
        city = {{params.city}},
        state = {{params.state}},
        pincode = {{params.pincode}},
        updated_at = NOW()
      WHERE id = {{params.id}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default updateAddress;
