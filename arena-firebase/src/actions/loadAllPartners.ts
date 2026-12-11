import { action } from '@arena/firebase-data';

function loadAllPartners() {
  return action('loadAllPartners', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT * FROM partners
      ORDER BY sort_order ASC, id ASC
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAllPartners;
