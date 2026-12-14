import { action } from '@arena/firebase-data';

function createTournament() {
  return action('createTournament', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO tournaments (game_id, title, mode_id, status, category, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured, is_sunday_special, entry_coins, arena_pass_eligible, arena_pass_early_access, room_id, room_password)
      SELECT {{params.gameId}}::int,
        {{params.title}},
        {{params.modeId}}::int,
        {{params.status}},
        COALESCE(NULLIF({{params.category}}, ''), 'regular'),
        {{params.entryFee}}::numeric,
        {{params.prizePool}}::numeric,
        {{params.maxParticipants}}::int,
        {{params.rules}},
        {{params.bannerUrl}},
        {{params.startTime}}::timestamptz,
        {{params.endTime}}::timestamptz,
        {{params.isFeatured}}::boolean,
        {{params.isSundaySpecial}}::boolean,
        {{params.entryCoins}}::int,
        COALESCE({{params.arenaPassEligible}}::boolean, FALSE),
        COALESCE({{params.arenaPassEarlyAccess}}::boolean, FALSE),
        NULLIF({{params.roomId}}, ''),
        NULLIF({{params.roomPassword}}, '')
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      RETURNING id;
    `,
  });
}

export default createTournament;
