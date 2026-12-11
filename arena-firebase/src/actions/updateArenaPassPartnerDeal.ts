import { action } from '@arena/firebase-data';

// Admin: updates a partner deal's details and replaces its eligible-tiers
// assignment with the given list of plan IDs.
function updateArenaPassPartnerDeal() {
  return action('updateArenaPassPartnerDeal', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH updated AS (
        UPDATE arena_pass_partner_deals SET
          title = {{params.title}},
          description = {{params.description}},
          category = {{params.category}},
          logo_url = {{params.logoUrl}},
          cta_label = {{params.ctaLabel}},
          cta_url = {{params.ctaUrl}},
          is_active = {{params.isActive}}::boolean,
          sort_order = {{params.sortOrder}}::int,
          updated_at = NOW()
        WHERE id = {{params.id}}::int
          AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        RETURNING id
      ),
      cleared AS (
        DELETE FROM arena_pass_partner_deal_tiers
        WHERE deal_id = (SELECT id FROM updated)
        RETURNING deal_id
      )
      INSERT INTO arena_pass_partner_deal_tiers (deal_id, plan_id)
      SELECT (SELECT id FROM updated), plan_id::int
      FROM unnest({{params.eligiblePlanIds}}::int[]) AS plan_id
      RETURNING deal_id;
    `,
  });
}

export default updateArenaPassPartnerDeal;
