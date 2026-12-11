import { action } from '@arena/firebase-data';

function sendPlayerMessage() {
  return action('sendPlayerMessage', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO support_messages (conversation_id, sender_type, sender_label, body)
      VALUES ({{params.conversationId}}::int, {{params.senderType}}, {{params.senderLabel}}, {{params.body}});

      UPDATE support_conversations
      SET
        last_message_preview = {{params.body}},
        last_message_at = NOW(),
        updated_at = NOW(),
        admin_unread_count = CASE WHEN {{params.senderType}} = 'player' THEN admin_unread_count + 1 ELSE admin_unread_count END,
        player_unread_count = CASE WHEN {{params.senderType}} = 'admin' THEN player_unread_count + 1 ELSE player_unread_count END
      WHERE id = {{params.conversationId}}::int;
    `,
  });
}

export default sendPlayerMessage;
