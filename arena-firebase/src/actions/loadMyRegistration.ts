import { action } from '@arena/firebase-data';

function loadMyRegistration() {
  return action('loadMyRegistration', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT r.* FROM registrations r
      JOIN player_profiles p ON p.id = r.player_id
      WHERE r.tournament_id = {{params.tournamentId}}::int
        AND p.user_email = {{params.userEmail}};
    `,
  });
}

export default loadMyRegistration;
