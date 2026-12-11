import { action } from '@arena/firebase-data';

function updatePartner() {
  return action('updatePartner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE partners SET
        name = {{params.name}},
        description = {{params.description}},
        website_url = {{params.websiteUrl}},
        logo_url = {{params.logoUrl}},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updatePartner;
