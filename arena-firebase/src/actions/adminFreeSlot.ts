import { action } from '@arena/firebase-data';

// Admin-only: frees an individual booked slot (e.g. no-show, dispute resolution),
// returning it to open status. Does not refund any amount paid automatically.
function adminFreeSlot() {
  return action('adminFreeSlot', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM registrations
      WHERE tournament_id = {{params.tournamentId}}::int AND slot_number = {{params.slotNumber}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default adminFreeSlot;
