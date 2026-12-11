import { action } from '@arena/firebase-data';

function loadAllUpiSettings() {
  return action('loadAllUpiSettings', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT s.*
      FROM upi_payment_settings s
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY s.sort_order ASC, s.id ASC;
    `,
  });
}

export default loadAllUpiSettings;
