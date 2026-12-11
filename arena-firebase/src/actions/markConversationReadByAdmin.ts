import { action } from '@arena/firebase-data';

function markConversationReadByAdmin() {
  return action('markConversationReadByAdmin', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET admin_unread_count = 0
      WHERE id = {{params.conversationId}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default markConversationReadByAdmin;
