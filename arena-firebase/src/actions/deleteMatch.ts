import { action } from '@arena/firebase-data';

function deleteMatch() {
  return action('deleteMatch', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM matches WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteMatch;
