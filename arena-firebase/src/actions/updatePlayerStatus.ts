import { action } from '@arena/firebase-data';

function updatePlayerStatus() {
  return action('updatePlayerStatus', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE player_profiles SET
        status = {{params.status}},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updatePlayerStatus;
