import { action } from '@arena/firebase-data';

function insertSiteFaqItem() {
  return action('insertSiteFaqItem', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO faq_items (question, answer, sort_order, is_active)
      SELECT {{params.question}}, {{params.answer}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertSiteFaqItem;
