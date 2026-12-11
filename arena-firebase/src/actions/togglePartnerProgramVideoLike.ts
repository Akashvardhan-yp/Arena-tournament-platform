import { action } from '@arena/firebase-data';

// Toggles a like: inserts if not liked, deletes if already liked, and keeps
// the denormalized like_count column in sync either way.
function togglePartnerProgramVideoLike() {
  return action('togglePartnerProgramVideoLike', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH existing AS (
        SELECT 1 FROM partner_program_video_likes
        WHERE video_id = {{params.videoId}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      removed AS (
        DELETE FROM partner_program_video_likes
        WHERE video_id = {{params.videoId}}::int AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND EXISTS (SELECT 1 FROM existing)
        RETURNING video_id
      ),
      added AS (
        INSERT INTO partner_program_video_likes (video_id, player_id)
        SELECT {{params.videoId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        WHERE NOT EXISTS (SELECT 1 FROM existing)
        RETURNING video_id
      ),
      changed AS (
        SELECT video_id, -1 AS delta FROM removed
        UNION ALL
        SELECT video_id, 1 AS delta FROM added
      )
      UPDATE partner_program_videos v
      SET like_count = like_count + changed.delta
      FROM changed
      WHERE v.id = changed.video_id
      RETURNING v.id, v.like_count, (changed.delta = 1) AS liked_by_me;
    `,
  });
}

export default togglePartnerProgramVideoLike;
