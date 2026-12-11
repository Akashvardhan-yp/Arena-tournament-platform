import { action } from '@arena/firebase-data';

function createStoreProduct() {
  return action('createStoreProduct', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO store_products (
        category_id, name, description, image_url, gallery_urls, price, original_price, discount_percent,
        rating, stock_quantity, is_best_seller, is_new_arrival, sort_order
      )
      SELECT {{params.categoryId}}::int, {{params.name}}, {{params.description}}, {{params.imageUrl}}, {{params.galleryUrls}},
        {{params.price}}::numeric, {{params.originalPrice}}::numeric, {{params.discountPercent}}::numeric,
        {{params.rating}}::numeric, {{params.stockQuantity}}::int, {{params.isBestSeller}}::boolean,
        {{params.isNewArrival}}::boolean, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      RETURNING id;
    `,
  });
}

export default createStoreProduct;
