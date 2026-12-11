import { action } from '@arena/firebase-data';

// Admin moderation: removes a single video without touching the partner's
// overall status, so problematic content can be taken down without
// suspending the whole account. Keeps the row (status='removed') so
// likes/comments/history remain auditable instead of being deleted.
function removePartnerProgramVideo() {
  return action('removePartnerProgramVideo', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      updated AS (
        UPDATE partner_program_videos SET
          status = 'removed',
          removed_by = {{ user.email }},
          removed_reason = {{params.reason}},
          removed_at = NOW(),
          updated_at = NOW()
        WHERE id = {{params.videoId}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id, player_id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT player_id, 'Video removed by admin',
          COALESCE('One of your Partner Program videos was removed. Reason: ' || {{params.reason}}, 'One of your Partner Program videos was removed by an admin.'),
          'warning'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default removePartnerProgramVideo;
