import { action } from '@arena/firebase-data';

function updatePartnerBenefit() {
  return action('updatePartnerBenefit', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE partner_benefits
      SET icon = {{params.icon}}, title = {{params.title}}, description = {{params.description}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updatePartnerBenefit;
