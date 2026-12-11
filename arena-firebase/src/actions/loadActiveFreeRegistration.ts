import { action } from '@arena/firebase-data';

// Returns the player's currently active free-match registration (if any),
// excluding Sunday Special and paid tournaments, and excluding tournaments
// that have already ended or been cancelled. Used to enforce the "one active
// free-match slot at a time" rule - Sunday Special matches are exempt.
function loadActiveFreeRegistration() {
  return action('loadActiveFreeRegistration', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT r.id, r.tournament_id, t.title
      FROM registrations r
      JOIN tournaments t ON t.id = r.tournament_id
      WHERE r.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND t.is_sunday_special = FALSE
        AND COALESCE(t.entry_fee, 0) = 0
        AND t.status IN ('upcoming', 'live')
        AND t.id != {{params.excludeTournamentId}}::int
      LIMIT 1;
    `,
  });
}

export default loadActiveFreeRegistration;
