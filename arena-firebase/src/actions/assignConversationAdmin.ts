import { action } from '@arena/firebase-data';

function assignConversationAdmin() {
  return action('assignConversationAdmin', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE support_conversations
      SET assigned_admin_email = {{params.adminEmail}}, updated_at = NOW()
      WHERE id = {{params.conversationId}}::int
        AND COALESCE(assigned_admin_email, '') = ''
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default assignConversationAdmin;
