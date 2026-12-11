import { action } from '@arena/firebase-data';

function deleteOldResolvedConversations() {
  return action('deleteOldResolvedConversations', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM support_conversations
      WHERE status = 'resolved'
        AND resolved_at IS NOT NULL
        AND resolved_at < NOW() - INTERVAL '3 days'
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteOldResolvedConversations;
