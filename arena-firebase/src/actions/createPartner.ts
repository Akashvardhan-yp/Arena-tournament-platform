import { action } from '@arena/firebase-data';

function createPartner() {
  return action('createPartner', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO partners (name, description, website_url, logo_url, sort_order)
      SELECT {{params.name}},
        {{params.description}},
        {{params.websiteUrl}},
        {{params.logoUrl}},
        COALESCE({{params.sortOrder}}::int, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM partners))
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createPartner;
