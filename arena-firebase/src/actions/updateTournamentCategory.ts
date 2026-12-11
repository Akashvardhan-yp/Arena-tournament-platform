import { action } from '@arena/firebase-data';

function updateTournamentCategory() {
  return action('updateTournamentCategory', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE tournament_categories
      SET name = {{params.name}}, description = {{params.description}}, schedule_text = {{params.scheduleText}},
        prize_pool = {{params.prizePool}}, entry_fee = {{params.entryFee}}, fair_play_badge = {{params.fairPlayBadge}},
        icon = {{params.icon}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateTournamentCategory;
