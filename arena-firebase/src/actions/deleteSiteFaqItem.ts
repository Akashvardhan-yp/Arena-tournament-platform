import { action } from '@arena/firebase-data';

function deleteSiteFaqItem() {
  return action('deleteSiteFaqItem', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM faq_items WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteSiteFaqItem;
