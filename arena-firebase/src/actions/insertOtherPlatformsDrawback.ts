import { action } from '@arena/firebase-data';

function insertOtherPlatformsDrawback() {
  return action('insertOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO other_platforms_drawbacks (label, sort_order, is_active)
      SELECT {{params.label}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertOtherPlatformsDrawback;
