import { action } from '@arena/firebase-data';

function deletePartner() {
  return action('deletePartner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM partners WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deletePartner;
