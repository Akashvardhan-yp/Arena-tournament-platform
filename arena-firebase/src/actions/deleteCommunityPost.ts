import { action } from '@arena/firebase-data';

function deleteCommunityPost() {
  return action('deleteCommunityPost', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM community_posts WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteCommunityPost;
