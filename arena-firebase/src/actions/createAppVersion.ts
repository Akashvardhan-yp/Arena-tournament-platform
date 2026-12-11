import { action } from '@arena/firebase-data';

// Admin-only: publishes a new app version. Publishing a new row is what
// triggers the mandatory update gate for every player again.
function createAppVersion() {
  return action('createAppVersion', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO app_versions (version_label, release_notes, download_url, created_by)
      SELECT {{params.versionLabel}}, {{params.releaseNotes}}, {{params.downloadUrl}}, {{ user.email }}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createAppVersion;
