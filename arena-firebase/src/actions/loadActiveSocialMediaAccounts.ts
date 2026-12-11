import { action } from '@arena/firebase-data';

function loadActiveSocialMediaAccounts() {
  return action('loadActiveSocialMediaAccounts', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM social_media_accounts
      WHERE is_active = TRUE
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadActiveSocialMediaAccounts;
