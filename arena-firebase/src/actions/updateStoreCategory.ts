import { action } from '@arena/firebase-data';

function updateStoreCategory() {
  return action('updateStoreCategory', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE store_categories SET
        name = {{params.name}},
        slug = {{params.slug}},
        image_url = {{params.imageUrl}},
        is_active = {{params.isActive}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateStoreCategory;
