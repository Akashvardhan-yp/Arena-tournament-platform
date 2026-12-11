import { action } from '@arena/firebase-data';

// Tells the upload dialog whether the current player can upload right now:
// - admins/moderators are always eligible (unlimited uploads)
// - creators are limited to 1 upload every 2 days; if on cooldown, returns
//   next_upload_at so the UI can show "next upload available on ...".
function loadCreatorUploadEligibility() {
  return action('loadCreatorUploadEligibility', 'SQL', {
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
      SELECT
        me.is_admin,
        me.is_program_partner,
        recent_upload.last_uploaded_at,
        CASE WHEN me.is_admin THEN NULL ELSE recent_upload.last_uploaded_at + INTERVAL '2 days' END AS next_upload_at,
        CASE
          WHEN me.is_admin THEN TRUE
          WHEN recent_upload.last_uploaded_at IS NULL THEN TRUE
          WHEN recent_upload.last_uploaded_at <= NOW() - INTERVAL '2 days' THEN TRUE
          ELSE FALSE
        END AS can_upload_now
      FROM me, recent_upload;
    `,
  });
}

export default loadCreatorUploadEligibility;
