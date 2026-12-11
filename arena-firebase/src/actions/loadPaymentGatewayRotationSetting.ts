import { action } from '@arena/firebase-data';

function loadPaymentGatewayRotationSetting() {
  return action('loadPaymentGatewayRotationSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM payment_gateway_rotation_settings
      ORDER BY id ASC
      LIMIT 1;
    `,
  });
}

export default loadPaymentGatewayRotationSetting;
