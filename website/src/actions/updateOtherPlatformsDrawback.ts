import { action } from '@arena/firebase-data';

function updateOtherPlatformsDrawback() {
  return action('updateOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE other_platforms_drawbacks
      SET label = {{params.label}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateOtherPlatformsDrawback;
