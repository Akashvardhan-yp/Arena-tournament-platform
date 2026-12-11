import { action } from '@arena/firebase-data';

function escalateConversation() {
  return action('escalateConversation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET status = 'awaiting_agent', resolved_at = NULL, updated_at = NOW()
      WHERE id = {{params.conversationId}}::int;
    `,
  });
}

export default escalateConversation;
