import { action } from '@arena/firebase-data';

function updateTournamentCategory() {
  return action('updateTournamentCategory', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE tournament_categories
      SET name = {{params.name}}, description = {{params.description}}, schedule_text = {{params.scheduleText}},
        prize_pool = {{params.prizePool}}, entry_fee = {{params.entryFee}}, fair_play_badge = {{params.fairPlayBadge}},
        icon = {{params.icon}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateTournamentCategory;
