import { action } from '@arena/firebase-data';

function cancelArenaPassSubscription() {
  return action('cancelArenaPassSubscription', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE arena_pass_subscriptions
      SET cancel_at_period_end = TRUE, updated_at = NOW()
      WHERE id = {{params.subscriptionId}}::int
        AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND status = 'active';
    `,
  });
}

export default cancelArenaPassSubscription;
