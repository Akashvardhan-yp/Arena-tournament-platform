import { action } from '@arena/firebase-data';

// Deactivating the Primary key also clears its Primary flag, since a
// disabled key can never be the one used while rotation is off.
function setPaymentGatewaySettingActive() {
  return action('setPaymentGatewaySettingActive', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE payment_gateway_settings SET
        is_active = {{params.isActive}}::boolean,
        is_primary = CASE WHEN {{params.isActive}}::boolean THEN is_primary ELSE FALSE END,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default setPaymentGatewaySettingActive;
