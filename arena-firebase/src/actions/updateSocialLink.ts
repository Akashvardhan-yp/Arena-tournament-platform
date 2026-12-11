import { action } from '@arena/firebase-data';

function updateSocialLink() {
  return action('updateSocialLink', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE social_links
      SET platform = {{params.platform}}, url = {{params.url}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateSocialLink;
