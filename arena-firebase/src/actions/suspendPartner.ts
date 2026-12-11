import { action } from '@arena/firebase-data';

// Suspends an approved Partner Program member: removes upload access and
// the partner badge, records an audit event, and notifies the player.
// Only players currently marked 'active' can be suspended.
function suspendPartner() {
  return action('suspendPartner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      updated AS (
        UPDATE player_profiles SET
          partner_status = 'suspended',
          is_program_partner = FALSE,
          updated_at = NOW()
        WHERE id = {{params.playerId}}::int
          AND partner_status = 'active'
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      logged AS (
        INSERT INTO partner_program_status_events (player_id, action, reason, performed_by)
        SELECT id, 'suspended', {{params.reason}}, {{ user.email }}
        FROM updated
        RETURNING id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT id, 'Partner Program access suspended',
          COALESCE('Your Partner Program access was suspended. Reason: ' || {{params.reason}}, 'Your Partner Program access was suspended by an admin.'),
          'warning'
        FROM updated
        RETURNING id
      )
      SELECT * FROM updated;
    `,
  });
}

export default suspendPartner;
