import { action } from '@arena/firebase-data';

function enterGiveaway() {
  return action('enterGiveaway', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO giveaway_entries (giveaway_id, player_id)
      VALUES ({{params.giveawayId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}))
      ON CONFLICT (giveaway_id, player_id) DO NOTHING;
    `,
  });
}

export default enterGiveaway;
