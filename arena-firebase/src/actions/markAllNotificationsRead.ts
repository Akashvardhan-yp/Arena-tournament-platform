import { action } from '@arena/firebase-data';

function markAllNotificationsRead() {
  return action('markAllNotificationsRead', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE notifications SET is_read = TRUE
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default markAllNotificationsRead;
