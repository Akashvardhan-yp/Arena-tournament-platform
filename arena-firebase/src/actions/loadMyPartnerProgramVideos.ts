import { action } from '@arena/firebase-data';

// A partner's own uploads (any status), for their "My Videos" management view.
function loadMyPartnerProgramVideos() {
  return action('loadMyPartnerProgramVideos', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT *
      FROM partner_program_videos
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY created_at DESC;
    `,
  });
}

export default loadMyPartnerProgramVideos;
