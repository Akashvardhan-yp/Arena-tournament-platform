import { action } from '@arena/firebase-data';

function deleteAddress() {
  return action('deleteAddress', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM store_addresses WHERE id = {{params.id}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default deleteAddress;
