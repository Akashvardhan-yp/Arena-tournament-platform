import { action } from '@arena/firebase-data';

function createStoreCategory() {
  return action('createStoreCategory', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO store_categories (name, slug, image_url, sort_order)
      SELECT {{params.name}}, {{params.slug}}, {{params.imageUrl}}, {{params.sortOrder}}::int
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createStoreCategory;
