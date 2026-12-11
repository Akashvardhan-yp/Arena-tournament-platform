import { action } from '@arena/firebase-data';

// Single video detail for the player/detail page.
function loadPartnerProgramVideo() {
  return action('loadPartnerProgramVideo', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        v.*,
        p.username,
        p.avatar_url,
        EXISTS (
          SELECT 1 FROM partner_program_video_likes l
          WHERE l.video_id = v.id AND l.player_id = {{params.viewerPlayerId}}::int
        ) AS liked_by_me
      FROM partner_program_videos v
      JOIN player_profiles p ON p.id = v.player_id
      WHERE v.id = {{params.id}}::int;
    `,
  });
}

export default loadPartnerProgramVideo;
