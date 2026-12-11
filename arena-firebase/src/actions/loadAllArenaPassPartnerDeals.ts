import { action } from '@arena/firebase-data';

// Admin: loads every partner deal with the list of tier IDs it is eligible
// for, for the eligible-tiers selector in the deal editor.
function loadAllArenaPassPartnerDeals() {
  return action('loadAllArenaPassPartnerDeals', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT d.*,
        COALESCE(
          json_agg(dt.plan_id) FILTER (WHERE dt.plan_id IS NOT NULL),
          '[]'
        ) AS eligible_plan_ids
      FROM arena_pass_partner_deals d
      LEFT JOIN arena_pass_partner_deal_tiers dt ON dt.deal_id = d.id
      GROUP BY d.id
      ORDER BY d.sort_order ASC, d.id ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllArenaPassPartnerDeals;
