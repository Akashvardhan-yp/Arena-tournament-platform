import { action } from '@arena/firebase-data';

// Determines whether a player has unlocked the Leaderboard: requires at
// least 5 matches played (player_profiles.total_matches) AND an account
// that is at least 7 days old (player_profiles.created_at). Returns the
// player's current progress so the UI can show a friendly locked screen.
function loadLeaderboardUnlockStatus() {
  return action('loadLeaderboardUnlockStatus', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        total_matches,
        created_at,
        EXTRACT(DAY FROM NOW() - created_at)::int AS account_age_days,
        (total_matches >= 5 AND created_at <= NOW() - INTERVAL '7 day') AS unlocked
      FROM player_profiles
      WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default loadLeaderboardUnlockStatus;
