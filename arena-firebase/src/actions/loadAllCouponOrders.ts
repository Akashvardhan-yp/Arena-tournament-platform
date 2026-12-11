import { action } from '@arena/firebase-data';

function loadAllCouponOrders() {
  return action('loadAllCouponOrders', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT co.*, b.name AS brand_name, b.logo_url AS brand_logo_url, p.username, p.user_email
      FROM coupon_orders co
      JOIN coupon_brands b ON b.id = co.brand_id
      JOIN player_profiles p ON p.id = co.player_id
      ORDER BY co.created_at DESC
      LIMIT 300
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllCouponOrders;
