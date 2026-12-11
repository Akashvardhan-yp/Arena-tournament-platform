import { action } from '@arena/firebase-data';

function loadAllPaymentGatewaySettings() {
  return action('loadAllPaymentGatewaySettings', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT s.*
      FROM payment_gateway_settings s
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY s.sort_order ASC, s.id ASC;
    `,
  });
}

export default loadAllPaymentGatewaySettings;
