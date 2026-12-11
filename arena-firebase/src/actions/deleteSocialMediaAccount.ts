import { action } from '@arena/firebase-data';

function deleteSocialMediaAccount() {
  return action('deleteSocialMediaAccount', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM social_media_accounts WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteSocialMediaAccount;
