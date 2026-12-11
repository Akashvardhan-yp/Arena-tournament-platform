import { action } from '@arena/firebase-data';

function createFaqItem() {
  return action('createFaqItem', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO support_faq_items (question, answer, sort_order)
      SELECT {{params.question}},
        {{params.answer}},
        COALESCE({{params.sortOrder}}::int, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM support_faq_items))
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createFaqItem;
