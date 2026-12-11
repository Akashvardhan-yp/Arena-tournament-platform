import { action } from '@arena/firebase-data';

function deleteStoreProductVariant() {
  return action('deleteStoreProductVariant', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM store_product_variants WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteStoreProductVariant;
