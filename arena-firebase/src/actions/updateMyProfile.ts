import { action } from '@arena/firebase-data';

function updateMyProfile() {
  return action('updateMyProfile', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE player_profiles SET
        username = {{params.username}},
        avatar_url = {{params.avatarUrl}},
        favorite_game_id = {{params.favoriteGameId}}::int,
        bio = {{params.bio}},
        birthday = {{params.birthday}}::date,
        updated_at = NOW()
      WHERE user_email = {{ user.email }};
    `,
  });
}

export default updateMyProfile;
