import { action } from '@arena/firebase-data';

function deletePartnerBenefit() {
  return action('deletePartnerBenefit', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM partner_benefits WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deletePartnerBenefit;
