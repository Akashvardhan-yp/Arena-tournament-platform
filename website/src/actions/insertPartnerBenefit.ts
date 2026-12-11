import { action } from '@arena/firebase-data';

function insertPartnerBenefit() {
  return action('insertPartnerBenefit', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO partner_benefits (icon, title, description, sort_order, is_active)
      VALUES ({{params.icon}}, {{params.title}}, {{params.description}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertPartnerBenefit;
