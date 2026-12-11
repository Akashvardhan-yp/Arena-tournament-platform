import { action } from '@arena/firebase-data';

// Checks whether the given player has already confirmed a specific app
// version, so the update gate stays dismissed until a newer version ships.
function loadMyAppVersionConfirmation() {
  return action('loadMyAppVersionConfirmation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT id FROM app_version_confirmations
      WHERE version_id = {{params.versionId}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      LIMIT 1;
    `,
  });
}

export default loadMyAppVersionConfirmation;
