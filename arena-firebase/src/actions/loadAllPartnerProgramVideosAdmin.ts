import { action } from '@arena/firebase-data';

// Admin moderation feed: every Partner Program video regardless of status,
// newest first, with uploader info for the video moderation screen.
function loadAllPartnerProgramVideosAdmin() {
  return action('loadAllPartnerProgramVideosAdmin', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT v.*, p.username, p.avatar_url, COUNT(*) OVER() AS total_count
      FROM partner_program_videos v
      JOIN player_profiles p ON p.id = v.player_id
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        AND ({{params.status}}::text IS NULL OR v.status = {{params.status}}::text)
        AND ({{params.search}}::text IS NULL OR v.title ILIKE '%' || {{params.search}}::text || '%' OR p.username ILIKE '%' || {{params.search}}::text || '%')
      ORDER BY v.created_at DESC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadAllPartnerProgramVideosAdmin;
