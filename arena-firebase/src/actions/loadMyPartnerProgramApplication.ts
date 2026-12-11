import { action } from '@arena/firebase-data';

// Latest application for the player, if any (they may have reapplied after
// a rejection, so this returns the most recent row only).
function loadMyPartnerProgramApplication() {
  return action('loadMyPartnerProgramApplication', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT *
      FROM partner_program_applications
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY created_at DESC
      LIMIT 1;
    `,
  });
}

export default loadMyPartnerProgramApplication;
