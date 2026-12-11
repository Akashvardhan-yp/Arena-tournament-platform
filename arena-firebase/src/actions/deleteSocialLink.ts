import { action } from '@arena/firebase-data';

function deleteSocialLink() {
  return action('deleteSocialLink', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM social_links WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteSocialLink;
