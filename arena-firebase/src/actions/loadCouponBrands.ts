import { action } from '@arena/firebase-data';

function loadCouponBrands() {
  return action('loadCouponBrands', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM coupon_brands
      ORDER BY sort_order ASC, id ASC;
    `,
  });
}

export default loadCouponBrands;
