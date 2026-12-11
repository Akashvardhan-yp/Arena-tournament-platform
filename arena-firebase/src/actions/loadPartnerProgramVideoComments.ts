import { action } from '@arena/firebase-data';

function loadPartnerProgramVideoComments() {
  return action('loadPartnerProgramVideoComments', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT c.*, p.username, p.avatar_url, COUNT(*) OVER() AS total_count
      FROM partner_program_video_comments c
      JOIN player_profiles p ON p.id = c.player_id
      WHERE c.video_id = {{params.videoId}}::int
      ORDER BY c.created_at ASC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadPartnerProgramVideoComments;
