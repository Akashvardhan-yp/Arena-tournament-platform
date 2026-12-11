import { action } from '@arena/firebase-data';

function createSocialMediaAccount() {
  return action('createSocialMediaAccount', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO social_media_accounts (platform, description, profile_url, website_url, logo_url, sort_order)
      SELECT {{params.platform}},
        {{params.description}},
        {{params.profileUrl}},
        {{params.websiteUrl}},
        {{params.logoUrl}},
        COALESCE({{params.sortOrder}}::int, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM social_media_accounts))
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createSocialMediaAccount;
