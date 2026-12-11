import { action } from '@arena/firebase-data';

function createArenaPassPartnerDeal() {
  return action('createArenaPassPartnerDeal', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH deal AS (
        INSERT INTO arena_pass_partner_deals (title, description, category, logo_url, cta_label, cta_url, sort_order)
        SELECT
          {{params.title}}, {{params.description}}, {{params.category}}, {{params.logoUrl}},
          {{params.ctaLabel}}, {{params.ctaUrl}}, COALESCE({{params.sortOrder}}::int, 0)
        WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING id
      )
      INSERT INTO arena_pass_partner_deal_tiers (deal_id, plan_id)
      SELECT deal.id, plan_id::int
      FROM deal, unnest({{params.eligiblePlanIds}}::int[]) AS plan_id
      RETURNING deal_id;
    `,
  });
}

export default createArenaPassPartnerDeal;
