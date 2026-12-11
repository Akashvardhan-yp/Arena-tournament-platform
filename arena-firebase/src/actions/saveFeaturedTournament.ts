import { action } from '@arena/firebase-data';

function saveFeaturedTournament() {
  return action('saveFeaturedTournament', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE featured_tournament
      SET title = {{params.title}}, game_name = {{params.gameName}}, prize_pool = {{params.prizePool}},
        entry_fee = {{params.entryFee}}, players_joined = {{params.playersJoined}}::int,
        players_capacity = {{params.playersCapacity}}::int, starts_at = {{params.startsAt}},
        is_live = {{params.isLive}}, updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default saveFeaturedTournament;
