import { action } from '@arena/firebase-data';

function createMyConversation() {
  return action('createMyConversation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO support_conversations (player_id, status, last_message_preview, last_message_at)
      VALUES ((SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'bot', NULL, NOW())
      ON CONFLICT (player_id) DO UPDATE SET updated_at = support_conversations.updated_at
      RETURNING *;
    `,
  });
}

export default createMyConversation;
