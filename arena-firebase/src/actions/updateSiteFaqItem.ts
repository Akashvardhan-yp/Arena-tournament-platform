import { action } from '@arena/firebase-data';

function updateSiteFaqItem() {
  return action('updateSiteFaqItem', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE faq_items
      SET question = {{params.question}}, answer = {{params.answer}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateSiteFaqItem;
