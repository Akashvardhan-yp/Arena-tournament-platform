import { action } from '@arena/firebase-data';

function loadMyProfile() {
  return action('loadMyProfile', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT p.*, g.name AS favorite_game_name
      FROM player_profiles p
      LEFT JOIN games g ON g.id = p.favorite_game_id
      WHERE p.user_email = {{params.userEmail}};
    `,
  });
}

export default loadMyProfile;
