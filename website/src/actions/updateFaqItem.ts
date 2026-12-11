import { action } from '@arena/firebase-data';

function updateFaqItem() {
  return action('updateFaqItem', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE faq_items
      SET question = {{params.question}}, answer = {{params.answer}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateFaqItem;
