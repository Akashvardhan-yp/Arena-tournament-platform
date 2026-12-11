import { action } from '@arena/firebase-data';

function resolveConversation() {
  return action('resolveConversation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET status = 'resolved', resolved_at = NOW(), updated_at = NOW()
      WHERE id = {{params.conversationId}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default resolveConversation;
