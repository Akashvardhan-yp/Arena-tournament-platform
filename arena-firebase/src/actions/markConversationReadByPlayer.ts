import { action } from '@arena/firebase-data';

function markConversationReadByPlayer() {
  return action('markConversationReadByPlayer', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET player_unread_count = 0
      WHERE id = {{params.conversationId}}::int;
    `,
  });
}

export default markConversationReadByPlayer;
