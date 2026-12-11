import { action } from '@arena/firebase-data';

function insertTrustBadge() {
  return action('insertTrustBadge', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO trust_badges (icon, label, sort_order, is_active)
      SELECT {{params.icon}}, {{params.label}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertTrustBadge;
