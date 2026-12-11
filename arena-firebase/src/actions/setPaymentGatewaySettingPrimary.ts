import { action } from '@arena/firebase-data';

// Marks a single active gateway key as Primary, demoting any previous
// primary key in the same transaction so exactly one primary key exists.
function setPaymentGatewaySettingPrimary() {
  return action('setPaymentGatewaySettingPrimary', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      demoted AS (
        UPDATE payment_gateway_settings SET is_primary = FALSE, updated_at = NOW()
        WHERE is_primary = TRUE AND id != {{params.id}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      )
      UPDATE payment_gateway_settings SET
        is_primary = TRUE,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND is_active = TRUE
        AND (SELECT ok FROM guard) = 1;
    `,
  });
}

export default setPaymentGatewaySettingPrimary;
