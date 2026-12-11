import { action } from '@arena/firebase-data';

function markNotificationRead() {
  return action('markNotificationRead', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE notifications SET is_read = TRUE
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default markNotificationRead;
