import { action } from '@arena/firebase-data';

function deletePartnerBenefit() {
  return action('deletePartnerBenefit', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM partner_benefits WHERE id = {{params.id}}::int;
    `,
  });
}

export default deletePartnerBenefit;
