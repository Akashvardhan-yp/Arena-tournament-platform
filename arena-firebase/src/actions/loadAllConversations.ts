import { action } from '@arena/firebase-data';

function loadAllConversations() {
  return action('loadAllConversations', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT
        c.*,
        p.username,
        p.user_email,
        p.avatar_url
      FROM support_conversations c
      JOIN player_profiles p ON p.id = c.player_id
      WHERE
        COALESCE({{params.status}}, '') = ''
        OR c.status = {{params.status}}
      ORDER BY c.last_message_at DESC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllConversations;
