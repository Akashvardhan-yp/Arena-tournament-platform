import { action } from '@arena/firebase-data';

// Restores a suspended partner without requiring a new application.
// Only players currently marked 'suspended' can be reactivated.
function reactivatePartner() {
  return action('reactivatePartner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      updated AS (
        UPDATE player_profiles SET
          partner_status = 'active',
          is_program_partner = TRUE,
          updated_at = NOW()
        WHERE id = {{params.playerId}}::int
          AND partner_status = 'suspended'
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      logged AS (
        INSERT INTO partner_program_status_events (player_id, action, reason, performed_by)
        SELECT id, 'reactivated', {{params.reason}}, {{ user.email }}
        FROM updated
        RETURNING id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT id, 'Partner Program access restored',
          'Your Partner Program access has been restored. You can upload videos again.',
          'success'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default reactivatePartner;
