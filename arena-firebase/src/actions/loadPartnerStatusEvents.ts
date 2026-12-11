import { action } from '@arena/firebase-data';

// Admin audit trail of suspend/reactivate events for a given partner.
function loadPartnerStatusEvents() {
  return action('loadPartnerStatusEvents', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM partner_program_status_events
      WHERE player_id = {{params.playerId}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY created_at DESC;
    `,
  });
}

export default loadPartnerStatusEvents;
