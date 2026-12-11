import { action } from '@arena/firebase-data';

function updateTrustBadge() {
  return action('updateTrustBadge', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE trust_badges
      SET icon = {{params.icon}}, label = {{params.label}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateTrustBadge;
