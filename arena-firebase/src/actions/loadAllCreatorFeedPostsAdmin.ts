import { action } from '@arena/firebase-data';

// Admin moderation feed: every Creators Feed post regardless of status,
// newest first, with author info for the moderation screen.
function loadAllCreatorFeedPostsAdmin() {
  return action('loadAllCreatorFeedPostsAdmin', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT cfp.*, pl.username, pl.avatar_url, COUNT(*) OVER() AS total_count
      FROM creator_feed_posts cfp
      JOIN player_profiles pl ON pl.id = cfp.player_id
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        AND ({{params.status}}::text IS NULL OR cfp.status = {{params.status}}::text)
        AND ({{params.search}}::text IS NULL OR cfp.caption ILIKE '%' || {{params.search}}::text || '%' OR pl.username ILIKE '%' || {{params.search}}::text || '%')
      ORDER BY cfp.created_at DESC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadAllCreatorFeedPostsAdmin;
