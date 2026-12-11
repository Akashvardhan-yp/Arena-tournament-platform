import { action } from '@arena/firebase-data';

function loadMyConversation() {
  return action('loadMyConversation', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM support_conversations
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default loadMyConversation;
