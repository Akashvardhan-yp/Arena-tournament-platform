import { action } from '@arena/firebase-data';

function updateTournamentSchedule() {
  return action('updateTournamentSchedule', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE tournament_schedules SET
        game_id = {{params.gameId}}::int,
        mode_id = {{params.modeId}}::int,
        title_template = {{params.titleTemplate}},
        daily_time = {{params.dailyTime}}::time,
        max_participants = {{params.maxParticipants}}::int,
        prize_pool = {{params.prizePool}}::numeric,
        rules = {{params.rules}},
        banner_url = {{params.bannerUrl}},
        is_featured = {{params.isFeatured}}::boolean,
        sunday_special_on_sunday = {{params.sundaySpecialOnSunday}}::boolean,
        entry_coins = {{params.entryCoins}}::int,
        sunday_entry_coins = {{params.sundayEntryCoins}}::int,
        reserve_all_slots = {{params.reserveAllSlots}}::boolean,
        is_active = {{params.isActive}}::boolean,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateTournamentSchedule;
