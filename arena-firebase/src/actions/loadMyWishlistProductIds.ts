import { action } from '@arena/firebase-data';

function loadMyWishlistProductIds() {
  return action('loadMyWishlistProductIds', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT product_id FROM player_wishlists
      WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }});
    `,
  });
}

export default loadMyWishlistProductIds;
