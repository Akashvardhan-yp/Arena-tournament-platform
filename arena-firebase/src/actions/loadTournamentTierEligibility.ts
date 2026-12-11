import { action } from '@arena/firebase-data';

// Loads the per-tier eligibility + early-access configuration for a single
// tournament (admin tournament editor tier-eligibility panel).
function loadTournamentTierEligibility() {
  return action('loadTournamentTierEligibility', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT pl.id AS plan_id, pl.tier_key, pl.name AS plan_name,
        te.id AS eligibility_id, te.early_access_minutes,
        (te.id IS NOT NULL) AS is_eligible
      FROM arena_pass_plans pl
      LEFT JOIN tournament_tier_eligibility te
        ON te.plan_id = pl.id AND te.tournament_id = {{params.tournamentId}}::int
      WHERE pl.is_active = TRUE
      ORDER BY pl.sort_order ASC;
    `,
  });
}

export default loadTournamentTierEligibility;
