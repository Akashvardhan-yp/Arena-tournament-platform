import { action } from '@arena/firebase-data';

// Returns the most recently published app version, if any. Used by every
// player-facing screen to decide whether the mandatory update gate should
// be shown.
function loadLatestAppVersion() {
  return action('loadLatestAppVersion', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM app_versions
      ORDER BY created_at DESC
      LIMIT 1;
    `,
  });
}

export default loadLatestAppVersion;
