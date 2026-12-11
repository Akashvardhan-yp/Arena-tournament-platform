import { action } from '@arena/firebase-data';

function savePartnerProgram() {
  return action('savePartnerProgram', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE partner_program
      SET headline = {{params.headline}}, description = {{params.description}},
        cta_label = {{params.ctaLabel}}, cta_url = {{params.ctaUrl}}, updated_at = NOW()
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default savePartnerProgram;
