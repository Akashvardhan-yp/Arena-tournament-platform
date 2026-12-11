import { action } from '@arena/firebase-data';

// Approves or rejects a pending application. Approving flips the player's
// is_program_partner flag so they immediately gain video hub upload access;
// rejecting leaves it false (they may re-apply later).
function reviewPartnerProgramApplication() {
  return action('reviewPartnerProgramApplication', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      updated AS (
        UPDATE partner_program_applications SET
          status = {{params.status}},
          review_note = {{params.reviewNote}},
          reviewed_by = {{ user.email }},
          reviewed_at = NOW(),
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND status = 'pending'
          AND (SELECT ok FROM guard) = 1
        RETURNING id, player_id, status
      ),
      partner_flag AS (
        UPDATE player_profiles SET
          is_program_partner = (updated.status = 'approved'),
          partner_status = (CASE WHEN updated.status = 'approved' THEN 'active' ELSE 'none' END),
          updated_at = NOW()
        FROM updated
        WHERE player_profiles.id = updated.player_id
        RETURNING player_profiles.id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT
          updated.player_id,
          CASE WHEN updated.status = 'approved' THEN 'Partner Program application approved' ELSE 'Partner Program application update' END,
          CASE WHEN updated.status = 'approved'
            THEN 'Congratulations! You are now an Arena League Partner. You can upload videos to the Partner Program hub.'
            ELSE 'Your Partner Program application was not approved this time. You can review the feedback and re-apply.'
          END,
          CASE WHEN updated.status = 'approved' THEN 'success' ELSE 'info' END
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default reviewPartnerProgramApplication;
