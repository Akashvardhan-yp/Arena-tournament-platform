import { action } from '@arena/firebase-data';

function loadRegistrationsByTournament() {
  return action('loadRegistrationsByTournament', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT r.*, p.username, p.avatar_url, booker.username AS booked_by_username,
        EXISTS (
          SELECT 1 FROM arena_pass_subscriptions s
          WHERE s.player_id = r.player_id AND s.status = 'active' AND s.current_period_end > NOW()
        ) AS is_arena_pass_member
      FROM registrations r
      JOIN player_profiles p ON p.id = r.player_id
      LEFT JOIN player_profiles booker ON booker.id = r.booked_by_player_id
      WHERE r.tournament_id = {{params.tournamentId}}::int
      ORDER BY r.slot_number ASC NULLS LAST, r.registered_at ASC;
    `,
  });
}

export default loadRegistrationsByTournament;
