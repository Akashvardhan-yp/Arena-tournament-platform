import { action } from '@arena/firebase-data';

function reopenConversationToBot() {
  return action('reopenConversationToBot', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET status = 'bot', resolved_at = NULL, updated_at = NOW()
      WHERE id = {{params.conversationId}}::int;
    `,
  });
}

export default reopenConversationToBot;
