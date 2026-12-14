import { action } from '@arena/firebase-data';

// Admin-only audit of issued/redeemed coupons. Keep the access check in the
// SQL action itself so the audit cannot be queried by a normal signed-in user.
function loadArenaPassCouponAudit() {
  return action('loadArenaPassCouponAudit', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
        SELECT c.*, p.username, p.user_email, t.title AS used_tournament_title
        FROM pass_coupons c
        JOIN player_profiles p ON p.id = c.player_id
        LEFT JOIN tournaments t ON t.id = c.used_tournament_id
        ORDER BY c.issued_at DESC
        LIMIT 300
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadArenaPassCouponAudit;
