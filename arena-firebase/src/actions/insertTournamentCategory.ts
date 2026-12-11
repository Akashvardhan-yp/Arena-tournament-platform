import { action } from '@arena/firebase-data';

function insertTournamentCategory() {
  return action('insertTournamentCategory', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO tournament_categories
        (name, description, schedule_text, prize_pool, entry_fee, fair_play_badge, icon, sort_order, is_active)
      SELECT
        {{params.name}}, {{params.description}}, {{params.scheduleText}}, {{params.prizePool}},
        {{params.entryFee}}, {{params.fairPlayBadge}}, {{params.icon}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertTournamentCategory;
