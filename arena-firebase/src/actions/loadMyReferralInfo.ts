import { action } from '@arena/firebase-data';

// Returns the player's referral code and a count of successful referral
// rewards issued so far (paid subscriptions completed by referred players).
function loadMyReferralInfo() {
  return action('loadMyReferralInfo', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.referral_code,
        (SELECT COUNT(*) FROM arena_pass_referral_rewards r WHERE r.referrer_player_id = p.id) AS successful_referrals
      FROM player_profiles p
      WHERE p.id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default loadMyReferralInfo;
