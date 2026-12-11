import { action } from '@arena/firebase-data';

// Creates a new player profile with a generated referral code. If a referral
// code was supplied (e.g. from a shared invite link), links the new player to
// the referrer for later Arena Pass referral rewards.
function createMyProfile() {
  return action('createMyProfile', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH referrer AS (
        SELECT id FROM player_profiles WHERE referral_code = {{params.referredByCode}}
      )
      INSERT INTO player_profiles (user_email, username, avatar_url, referral_code, referred_by_player_id)
      VALUES (
        {{ user.email }},
        {{params.username}},
        {{params.avatarUrl}},
        'AP-' || UPPER(SUBSTRING(MD5({{ user.email }} || '-' || RANDOM()::text), 1, 7)),
        (SELECT id FROM referrer)
      )
      ON CONFLICT (user_email) DO NOTHING;
    `,
  });
}

export default createMyProfile;
