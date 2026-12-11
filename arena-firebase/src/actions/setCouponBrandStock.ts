import { action } from '@arena/firebase-data';

function setCouponBrandStock() {
  return action('setCouponBrandStock', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE coupon_brands SET in_stock = {{params.inStock}}::boolean, updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default setCouponBrandStock;
