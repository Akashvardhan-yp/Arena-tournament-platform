import { action } from '@arena/firebase-data';

// Records that a player has confirmed they updated to the given app
// version. Safe to call more than once per player/version.
function confirmAppVersion() {
  return action('confirmAppVersion', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO app_version_confirmations (version_id, player_id)
      VALUES ({{params.versionId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}))
      ON CONFLICT (version_id, player_id) DO NOTHING;
    `,
  });
}

export default confirmAppVersion;
