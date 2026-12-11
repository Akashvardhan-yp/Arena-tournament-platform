import { action } from '@arena/firebase-data';

function insertSocialLink() {
  return action('insertSocialLink', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO social_links (platform, url, sort_order, is_active)
      SELECT {{params.platform}}, {{params.url}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertSocialLink;
