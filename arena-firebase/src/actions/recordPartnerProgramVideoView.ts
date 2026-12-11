import { action } from '@arena/firebase-data';

// Records a view (deduped per player+video) and bumps the denormalized
// view_count only on first view from that player.
function recordPartnerProgramVideoView() {
  return action('recordPartnerProgramVideoView', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH ins AS (
        INSERT INTO partner_program_video_views (video_id, player_id)
        VALUES ({{params.videoId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}))
        ON CONFLICT (video_id, player_id) DO NOTHING
        RETURNING video_id
      )
      UPDATE partner_program_videos v
      SET view_count = view_count + 1
      FROM ins
      WHERE v.id = ins.video_id
      RETURNING v.id, v.view_count;
    `,
  });
}

export default recordPartnerProgramVideoView;
