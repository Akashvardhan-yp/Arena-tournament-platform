import { action } from '@arena/firebase-data';

function insertFaqItem() {
  return action('insertFaqItem', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO faq_items (question, answer, sort_order, is_active)
      VALUES ({{params.question}}, {{params.answer}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertFaqItem;
