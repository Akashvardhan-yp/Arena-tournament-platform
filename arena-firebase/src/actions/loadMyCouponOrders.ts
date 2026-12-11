import { action } from '@arena/firebase-data';

function loadMyCouponOrders() {
  return action('loadMyCouponOrders', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT co.*, b.name AS brand_name, b.logo_url AS brand_logo_url
      FROM coupon_orders co
      JOIN coupon_brands b ON b.id = co.brand_id
      WHERE co.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY co.created_at DESC;
    `,
  });
}

export default loadMyCouponOrders;
