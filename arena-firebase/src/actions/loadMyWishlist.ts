import { action } from '@arena/firebase-data';

function loadMyWishlist() {
  return action('loadMyWishlist', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT pw.id AS wishlist_id, pw.player_id, pw.created_at AS saved_at,
        sp.*, sc.name AS category_name, sc.slug AS category_slug,
        COALESCE(
          json_agg(
            json_build_object(
              'id', spv.id,
              'product_id', spv.product_id,
              'name', spv.name,
              'options', spv.options,
              'price', spv.price,
              'stock_quantity', spv.stock_quantity,
              'is_active', spv.is_active,
              'sort_order', spv.sort_order
            ) ORDER BY spv.sort_order, spv.id
          ) FILTER (WHERE spv.id IS NOT NULL AND spv.is_active = TRUE), '[]'
        ) AS variants
      FROM player_wishlists pw
      JOIN store_products sp ON sp.id = pw.product_id
      LEFT JOIN store_categories sc ON sc.id = sp.category_id
      LEFT JOIN store_product_variants spv ON spv.product_id = sp.id
      WHERE pw.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      GROUP BY pw.id, pw.player_id, pw.created_at, sp.id, sc.name, sc.slug
      ORDER BY pw.created_at DESC;
    `,
  });
}

export default loadMyWishlist;
