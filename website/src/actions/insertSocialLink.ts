import { action } from '@arena/firebase-data';

function insertSocialLink() {
  return action('insertSocialLink', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO social_links (platform, url, sort_order, is_active)
      VALUES ({{params.platform}}, {{params.url}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertSocialLink;
