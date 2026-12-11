import { action } from '@arena/firebase-data';

// Creates a video hub entry. Approved partners/creators may publish
// (enforced via the is_program_partner flag), and admins/moderators may
// always publish regardless of that flag.
// - Admin uploads: uploaded_by_role='admin', no expiry, unlimited uploads.
// - Creator uploads: uploaded_by_role='creator', expires 28 days after
//   publish, and limited to 1 upload every 2 days (enforced here so it
//   can't be bypassed from the client).
function createPartnerProgramVideo() {
  return action('createPartnerProgramVideo', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH me AS (
        SELECT p.id, p.is_program_partner,
          (LOWER({{ user.role }}) IN ('admin', 'moderator')) AS is_admin
        FROM player_profiles p
        WHERE p.id = {{params.playerId}}::int AND p.user_email = {{ user.email }}
      ),
      recent_upload AS (
        SELECT MAX(created_at) AS last_uploaded_at
        FROM partner_program_videos
        WHERE player_id = {{params.playerId}}::int AND uploaded_by_role = 'creator'
      )
      INSERT INTO partner_program_videos (
        player_id, title, description, video_url, thumbnail_url, duration_seconds,
        uploaded_by_role, expires_at
      )
      SELECT
        me.id, {{params.title}}, {{params.description}}, {{params.videoUrl}}, {{params.thumbnailUrl}}, {{params.durationSeconds}}::int,
        CASE WHEN me.is_admin THEN 'admin' ELSE 'creator' END,
        CASE WHEN me.is_admin THEN NULL ELSE NOW() + INTERVAL '28 days' END
      FROM me, recent_upload
      WHERE (me.is_admin OR me.is_program_partner = TRUE)
        AND (me.is_admin OR recent_upload.last_uploaded_at IS NULL OR recent_upload.last_uploaded_at <= NOW() - INTERVAL '2 days')
      RETURNING id;
    `,
  });
}

export default createPartnerProgramVideo;
