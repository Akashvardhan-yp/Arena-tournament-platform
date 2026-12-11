import { action } from '@arena/firebase-data';

function loadMessagesByConversation() {
  return action('loadMessagesByConversation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM support_messages
      WHERE conversation_id = {{params.conversationId}}::int
      ORDER BY created_at ASC, id ASC;
    `,
  });
}

export default loadMessagesByConversation;
