import { action } from '@arena/firebase-data';

function insertTrustBadge() {
  return action('insertTrustBadge', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO trust_badges (icon, label, sort_order, is_active)
      VALUES ({{params.icon}}, {{params.label}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertTrustBadge;
