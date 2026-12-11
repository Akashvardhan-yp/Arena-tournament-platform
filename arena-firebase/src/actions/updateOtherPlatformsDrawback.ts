import { action } from '@arena/firebase-data';

function updateOtherPlatformsDrawback() {
  return action('updateOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE other_platforms_drawbacks
      SET label = {{params.label}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateOtherPlatformsDrawback;
