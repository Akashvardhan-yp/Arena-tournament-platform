import { action } from '@arena/firebase-data';

function updateCouponBrand() {
  return action('updateCouponBrand', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE coupon_brands SET
        name = {{params.name}},
        logo_url = {{params.logoUrl}},
        discount_percent = {{params.discountPercent}}::numeric,
        coins_per_ten_rupees = {{params.coinsPerTenRupees}}::int,
        min_amount = {{params.minAmount}}::numeric,
        max_amount = {{params.maxAmount}}::numeric,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateCouponBrand;
