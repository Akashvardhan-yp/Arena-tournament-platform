import { action } from '@arena/firebase-data';

// Player-facing: active partner deals eligible for the player's current
// membership tier. If the player has no active subscription, no deals are
// returned (partner deals are a paid-membership perk).
function loadArenaPassPartnerDeals() {
  return action('loadArenaPassPartnerDeals', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT DISTINCT d.*
      FROM arena_pass_partner_deals d
      JOIN arena_pass_partner_deal_tiers dt ON dt.deal_id = d.id
      WHERE d.is_active = TRUE
        AND dt.plan_id = {{params.planId}}::int
      ORDER BY d.sort_order ASC, d.id ASC;
    `,
  });
}

export default loadArenaPassPartnerDeals;
