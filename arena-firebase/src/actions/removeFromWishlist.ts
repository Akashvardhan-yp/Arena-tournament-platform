import { action } from '@arena/firebase-data';

function removeFromWishlist() {
  return action('removeFromWishlist', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM player_wishlists
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND product_id = {{params.productId}}::int;
    `,
  });
}

export default removeFromWishlist;
