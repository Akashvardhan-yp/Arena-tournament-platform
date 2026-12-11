import { action } from '@arena/firebase-data';

function loadMyPassCoupons() {
  return action('loadMyPassCoupons', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM pass_coupons
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ORDER BY
        CASE status WHEN 'available' THEN 0 WHEN 'used' THEN 1 ELSE 2 END,
        issued_at DESC;
    `,
  });
}

export default loadMyPassCoupons;
