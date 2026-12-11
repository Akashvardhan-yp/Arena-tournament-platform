import { action } from '@arena/firebase-data';

function updateCommunityPost() {
  return action('updateCommunityPost', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE community_posts
      SET
        title = {{params.title}},
        body = {{params.body}},
        image_url = {{params.imageUrl}},
        is_pinned = COALESCE({{params.isPinned}}::boolean, FALSE),
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateCommunityPost;
