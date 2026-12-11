import { action } from '@arena/firebase-data';

function updatePaymentGatewayRotationSetting() {
  return action('updatePaymentGatewayRotationSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE payment_gateway_rotation_settings SET
        rotate_usage = {{params.rotateUsage}}::boolean,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updatePaymentGatewayRotationSetting;
