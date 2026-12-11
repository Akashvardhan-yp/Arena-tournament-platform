import { action } from '@arena/firebase-data';

function createTournamentSchedule() {
  return action('createTournamentSchedule', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO tournament_schedules (
        game_id, mode_id, title_template, daily_time, max_participants, prize_pool,
        rules, banner_url, is_featured, sunday_special_on_sunday, entry_coins,
        sunday_entry_coins, reserve_all_slots, is_active
      )
      SELECT {{params.gameId}}::int,
        {{params.modeId}}::int,
        {{params.titleTemplate}},
        {{params.dailyTime}}::time,
        {{params.maxParticipants}}::int,
        {{params.prizePool}}::numeric,
        {{params.rules}},
        {{params.bannerUrl}},
        {{params.isFeatured}}::boolean,
        {{params.sundaySpecialOnSunday}}::boolean,
        {{params.entryCoins}}::int,
        {{params.sundayEntryCoins}}::int,
        {{params.reserveAllSlots}}::boolean,
        {{params.isActive}}::boolean
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createTournamentSchedule;
