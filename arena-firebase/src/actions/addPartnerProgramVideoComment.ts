import { action } from '@arena/firebase-data';

// Adds a comment and keeps the denormalized comment_count column in sync.
function addPartnerProgramVideoComment() {
  return action('addPartnerProgramVideoComment', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH ins AS (
        INSERT INTO partner_program_video_comments (video_id, player_id, comment)
        VALUES ({{params.videoId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.comment}})
        RETURNING id, video_id, player_id, comment, created_at
      ),
      bumped AS (
        UPDATE partner_program_videos v
        SET comment_count = comment_count + 1
        FROM ins
        WHERE v.id = ins.video_id
        RETURNING v.id
      )
      SELECT * FROM ins;
    `,
  });
}

export default addPartnerProgramVideoComment;
