import { action } from '@arena/firebase-data';

function castPollVote() {
  return action('castPollVote', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO poll_votes (poll_id, option_id, player_id)
      VALUES ({{params.pollId}}::int, {{params.optionId}}::int, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}))
      ON CONFLICT (poll_id, player_id) DO NOTHING;
    `,
  });
}

export default castPollVote;
