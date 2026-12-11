import { action } from '@arena/firebase-data';

function deleteOtherPlatformsDrawback() {
  return action('deleteOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM other_platforms_drawbacks WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteOtherPlatformsDrawback;
