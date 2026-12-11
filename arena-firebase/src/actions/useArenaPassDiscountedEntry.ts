import { action } from '@arena/firebase-data';

// Records that a player used one of their tier's discounted tournament
// entries this month (only inserts if they still have allowance remaining -
// prevents race conditions from exceeding the monthly cap). Returns the
// inserted row id, or null if the player was already at their cap.
function useArenaPassDiscountedEntry() {
  return action('useArenaPassDiscountedEntry', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH sub AS (
        SELECT s.id AS subscription_id, p.discounted_entries_per_month
        FROM arena_pass_subscriptions s
        JOIN arena_pass_plans p ON p.id = s.plan_id
        WHERE s.id = {{params.subscriptionId}}::int
          AND s.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND s.status = 'active'
      ),
      used_this_month AS (
        SELECT COUNT(*) AS cnt FROM arena_pass_discounted_entries e
        WHERE e.subscription_id = (SELECT subscription_id FROM sub)
          AND date_trunc('month', e.used_at) = date_trunc('month', NOW())
      )
      INSERT INTO arena_pass_discounted_entries (player_id, subscription_id, tournament_id, registration_id)
      SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), sub.subscription_id, {{params.tournamentId}}::int, {{params.registrationId}}::int
      FROM sub, used_this_month
      WHERE used_this_month.cnt < sub.discounted_entries_per_month
      RETURNING id;
    `,
  });
}

export default useArenaPassDiscountedEntry;
