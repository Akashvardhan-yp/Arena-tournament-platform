import { action } from '@arena/firebase-data';

function deleteOtherPlatformsDrawback() {
  return action('deleteOtherPlatformsDrawback', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM other_platforms_drawbacks WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteOtherPlatformsDrawback;
