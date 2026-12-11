import { action } from '@arena/firebase-data';

function updateSocialLink() {
  return action('updateSocialLink', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE social_links
      SET platform = {{params.platform}}, url = {{params.url}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateSocialLink;
