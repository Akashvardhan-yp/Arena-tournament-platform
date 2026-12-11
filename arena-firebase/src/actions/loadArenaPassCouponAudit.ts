import { action } from '@arena/firebase-data';

// Admin visibility: issued and redeemed Arena Pass coupons across all tiers,
// for support/reporting.
function loadArenaPassCouponAudit() {
  return action('loadArenaPassCouponAudit', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT c.*, p.username, p.user_email, t.title AS used_tournament_title
      FROM pass_coupons c
      JOIN player_profiles p ON p.id = c.player_id
      LEFT JOIN tournaments t ON t.id = c.used_tournament_id
      ORDER BY c.issued_at DESC
      LIMIT 300;
    `,
  });
}

export default loadArenaPassCouponAudit;
