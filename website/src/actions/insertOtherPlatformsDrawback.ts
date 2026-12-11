import { action } from '@arena/firebase-data';

function insertOtherPlatformsDrawback() {
  return action('insertOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO other_platforms_drawbacks (label, sort_order, is_active)
      VALUES ({{params.label}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertOtherPlatformsDrawback;
