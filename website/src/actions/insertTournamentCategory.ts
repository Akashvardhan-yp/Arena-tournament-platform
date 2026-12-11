import { action } from '@arena/firebase-data';

function insertTournamentCategory() {
  return action('insertTournamentCategory', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO tournament_categories
        (name, description, schedule_text, prize_pool, entry_fee, fair_play_badge, icon, sort_order, is_active)
      VALUES
        ({{params.name}}, {{params.description}}, {{params.scheduleText}}, {{params.prizePool}},
         {{params.entryFee}}, {{params.fairPlayBadge}}, {{params.icon}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertTournamentCategory;
