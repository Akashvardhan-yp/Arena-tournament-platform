import { action } from '@arena/firebase-data';

function loadSiteSettings() {
  return action('loadSiteSettings', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM site_settings ORDER BY id ASC LIMIT 1;
    `,
  });
}

export default loadSiteSettings;
