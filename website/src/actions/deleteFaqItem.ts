import { action } from '@arena/firebase-data';

function deleteFaqItem() {
  return action('deleteFaqItem', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM faq_items WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteFaqItem;
