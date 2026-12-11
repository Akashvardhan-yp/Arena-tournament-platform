import { action } from '@arena/firebase-data';

function updatePartnerBenefit() {
  return action('updatePartnerBenefit', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE partner_benefits
      SET icon = {{params.icon}}, title = {{params.title}}, description = {{params.description}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updatePartnerBenefit;
