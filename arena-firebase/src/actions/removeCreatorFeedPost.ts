import { action } from '@arena/firebase-data';

// Admin moderation: removes any Creators Feed post (admin- or
// creator-authored) without deleting the row, so the poll/vote history
// remains auditable. Notifies the original author with the reason.
function removeCreatorFeedPost() {
  return action('removeCreatorFeedPost', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      updated AS (
        UPDATE creator_feed_posts SET
          status = 'removed',
          removed_by = {{ user.email }},
          removed_reason = {{params.reason}},
          removed_at = NOW(),
          updated_at = NOW()
        WHERE id = {{params.postId}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id, player_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Post removed by admin',
          COALESCE('Your Creators Feed post was removed. Reason: ' || {{params.reason}}, 'Your Creators Feed post was removed by an admin.'),
          'warning'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default removeCreatorFeedPost;
