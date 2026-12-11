import { action } from '@arena/firebase-data';

// Admin-only: lists all published app versions (most recent first) with the
// number of players who have confirmed each one, so admins can track update
// rollout progress.
function loadAppVersions() {
  return action('loadAppVersions', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        v.*,
        (SELECT COUNT(*) FROM app_version_confirmations c WHERE c.version_id = v.id) AS confirmed_count,
        (SELECT COUNT(*) FROM player_profiles) AS total_players
      FROM app_versions v
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY v.created_at DESC;
    `,
  });
}

export default loadAppVersions;
