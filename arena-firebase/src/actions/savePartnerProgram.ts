import { action } from '@arena/firebase-data';

function savePartnerProgram() {
  return action('savePartnerProgram', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE partner_program
      SET headline = {{params.headline}}, description = {{params.description}},
        cta_label = {{params.ctaLabel}}, cta_url = {{params.ctaUrl}}, updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default savePartnerProgram;
