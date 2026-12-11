import { action } from '@arena/firebase-data';

function updateTrustBadge() {
  return action('updateTrustBadge', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE trust_badges
      SET icon = {{params.icon}}, label = {{params.label}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateTrustBadge;
