import { action } from '@arena/firebase-data';

function addToWishlist() {
  return action('addToWishlist', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO player_wishlists (player_id, product_id)
      VALUES ((SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.productId}}::int)
      ON CONFLICT (player_id, product_id) DO NOTHING
      RETURNING id;
    `,
  });
}

export default addToWishlist;
