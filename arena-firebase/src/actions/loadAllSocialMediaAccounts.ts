import { action } from '@arena/firebase-data';

function loadAllSocialMediaAccounts() {
  return action('loadAllSocialMediaAccounts', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT * FROM social_media_accounts
      ORDER BY sort_order ASC, id ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllSocialMediaAccounts;
