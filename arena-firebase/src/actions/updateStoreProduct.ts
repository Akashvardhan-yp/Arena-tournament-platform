import { action } from '@arena/firebase-data';

function updateStoreProduct() {
  return action('updateStoreProduct', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE store_products SET
        category_id = {{params.categoryId}}::int,
        name = {{params.name}},
        description = {{params.description}},
        image_url = {{params.imageUrl}},
        gallery_urls = {{params.galleryUrls}},
        price = {{params.price}}::numeric,
        original_price = {{params.originalPrice}}::numeric,
        discount_percent = {{params.discountPercent}}::numeric,
        rating = {{params.rating}}::numeric,
        stock_quantity = {{params.stockQuantity}}::int,
        out_of_stock = ({{params.stockQuantity}}::int <= 0) OR {{params.outOfStock}}::boolean,
        is_best_seller = {{params.isBestSeller}}::boolean,
        is_new_arrival = {{params.isNewArrival}}::boolean,
        is_active = {{params.isActive}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateStoreProduct;
