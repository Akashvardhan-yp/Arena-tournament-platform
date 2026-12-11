import { action } from '@arena/firebase-data';

// YouTube-style feed of published videos, newest first, with per-viewer
// liked_by_me flag so the UI can toggle the like button state. Creator
// videos disappear once their 28-day expiry passes; admin videos
// (expires_at IS NULL) never expire.
function loadPartnerProgramVideos() {
  return action('loadPartnerProgramVideos', 'SQL', {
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
      WHERE v.status = 'published'
        AND (v.expires_at IS NULL OR v.expires_at > NOW())
        AND ({{params.search}}::text IS NULL OR v.title ILIKE '%' || {{params.search}}::text || '%')
      ORDER BY v.created_at DESC;
    `,
  });
}

export default loadPartnerProgramVideos;
