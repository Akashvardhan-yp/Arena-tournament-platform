import { action } from '@arena/firebase-data';

function createCouponBrand() {
  return action('createCouponBrand', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO coupon_brands (name, logo_url, discount_percent, coins_per_ten_rupees, min_amount, max_amount, sort_order)
      SELECT {{params.name}}, {{params.logoUrl}}, {{params.discountPercent}}::numeric, {{params.coinsPerTenRupees}}::int,
        {{params.minAmount}}::numeric, {{params.maxAmount}}::numeric, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createCouponBrand;
