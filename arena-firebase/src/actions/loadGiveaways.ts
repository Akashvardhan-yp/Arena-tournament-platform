import { action } from '@arena/firebase-data';

function loadGiveaways() {
  return action('loadGiveaways', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        g.*,
        COALESCE(ec.entry_count, 0) AS entry_count,
        (me.id IS NOT NULL) AS has_entered,
        w.username AS winner_username
      FROM giveaways g
      LEFT JOIN (
        SELECT giveaway_id, COUNT(*) AS entry_count
        FROM giveaway_entries
        GROUP BY giveaway_id
      ) ec ON ec.giveaway_id = g.id
      LEFT JOIN giveaway_entries me ON me.giveaway_id = g.id AND me.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      LEFT JOIN player_profiles w ON w.id = g.winner_player_id
      ORDER BY g.status ASC, g.ends_at DESC;
    `,
  });
}

export default loadGiveaways;
