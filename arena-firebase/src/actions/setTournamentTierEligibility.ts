import { action } from '@arena/firebase-data';

// Admin: replaces a tournament's tier-eligibility list with the given set of
// plan IDs (each with its own early-access-minutes window), and keeps the
// legacy `arena_pass_eligible` / `arena_pass_early_access` columns on
// tournaments in sync for any code that still reads them.
function setTournamentTierEligibility() {
  return action('setTournamentTierEligibility', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH cleared AS (
        DELETE FROM tournament_tier_eligibility
        WHERE tournament_id = {{params.tournamentId}}::int
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING tournament_id
      ),
      inserted AS (
        INSERT INTO tournament_tier_eligibility (tournament_id, plan_id, early_access_minutes)
        SELECT {{params.tournamentId}}::int, (item->>'planId')::int, COALESCE((item->>'earlyAccessMinutes')::int, 0)
        FROM json_array_elements({{params.tiers}}::json) AS item
        RETURNING id, early_access_minutes
      )
      UPDATE tournaments SET
        arena_pass_eligible = EXISTS (SELECT 1 FROM inserted),
        arena_pass_early_access = EXISTS (SELECT 1 FROM inserted WHERE early_access_minutes > 0)
      WHERE id = {{params.tournamentId}}::int;
    `,
  });
}

export default setTournamentTierEligibility;
