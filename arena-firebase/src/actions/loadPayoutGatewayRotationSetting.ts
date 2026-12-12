import { action } from '@arena/firebase-data';

function loadPayoutGatewayRotationSetting() {
  return action('loadPayoutGatewayRotationSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT id, rotate_usage FROM payout_gateway_rotation_settings
      ORDER BY id ASC
      LIMIT 1;
    `,
  });
}

export default loadPayoutGatewayRotationSetting;
