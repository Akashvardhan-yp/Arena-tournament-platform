import { action } from '@arena/firebase-data';

function insertPartnerBenefit() {
  return action('insertPartnerBenefit', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO partner_benefits (icon, title, description, sort_order, is_active)
      SELECT {{params.icon}}, {{params.title}}, {{params.description}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertPartnerBenefit;
