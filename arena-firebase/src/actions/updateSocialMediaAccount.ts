import { action } from '@arena/firebase-data';

function updateSocialMediaAccount() {
  return action('updateSocialMediaAccount', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE social_media_accounts SET
        platform = {{params.platform}},
        description = {{params.description}},
        profile_url = {{params.profileUrl}},
        website_url = {{params.websiteUrl}},
        logo_url = {{params.logoUrl}},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateSocialMediaAccount;
