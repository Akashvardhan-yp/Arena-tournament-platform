import { action } from '@arena/firebase-data';

function loadNotificationsByPlayer() {
  return action('loadNotificationsByPlayer', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM notifications
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY created_at DESC
      LIMIT 50;
    `,
  });
}

export default loadNotificationsByPlayer;
