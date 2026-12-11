import { action } from '@arena/firebase-data';

function loadConversationById() {
  return action('loadConversationById', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        c.*,
        p.username,
        p.user_email,
        p.avatar_url
      FROM support_conversations c
      JOIN player_profiles p ON p.id = c.player_id
      WHERE c.id = {{params.id}}::int;
    `,
  });
}

export default loadConversationById;
