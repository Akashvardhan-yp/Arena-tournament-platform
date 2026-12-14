import { action } from '@arena/firebase-data';

// Upload eligibility is checked against the approved, active Partner Program
// state. A suspended or unapproved applicant cannot upload, even if an old
// profile flag was left behind.
function loadCreatorUploadEligibility() {
  return action('loadCreatorUploadEligibility', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH me AS (
        SELECT p.id,
          (p.is_program_partner = TRUE AND p.partner_status = 'active') AS is_approved_partner,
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
        me.is_approved_partner AS is_program_partner,
        recent_upload.last_uploaded_at,
        CASE WHEN me.is_admin THEN NULL ELSE recent_upload.last_uploaded_at + INTERVAL '2 days' END AS next_upload_at,
        CASE
          WHEN me.is_admin THEN TRUE
          WHEN me.is_approved_partner IS NOT TRUE THEN FALSE
          WHEN recent_upload.last_uploaded_at IS NULL THEN TRUE
          WHEN recent_upload.last_uploaded_at <= NOW() - INTERVAL '2 days' THEN TRUE
          ELSE FALSE
        END AS can_upload_now
      FROM me, recent_upload;
    `,
  });
}

export default loadCreatorUploadEligibility;
