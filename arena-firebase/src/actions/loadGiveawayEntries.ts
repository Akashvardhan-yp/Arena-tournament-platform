import { action } from '@arena/firebase-data';

function loadGiveawayEntries() {
  return action('loadGiveawayEntries', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT e.id, e.giveaway_id, e.player_id, e.created_at, p.username, p.avatar_url
      FROM giveaway_entries e
      JOIN player_profiles p ON p.id = e.player_id
      WHERE e.giveaway_id = {{params.giveawayId}}::int
      ORDER BY e.created_at ASC;
    `,
  });
}

export default loadGiveawayEntries;
