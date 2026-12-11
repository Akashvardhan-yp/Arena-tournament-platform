import { action } from '@arena/firebase-data';

// Marks a single active UPI ID as Primary, demoting any previous primary ID
// in the same transaction so exactly one primary UPI ID exists. Mirrors
// setPaymentGatewaySettingPrimary.
function setUpiSettingPrimary() {
  return action('setUpiSettingPrimary', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      demoted AS (
        UPDATE upi_payment_settings SET is_primary = FALSE, updated_at = NOW()
        WHERE is_primary = TRUE AND id != {{params.id}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      )
      UPDATE upi_payment_settings SET
        is_primary = TRUE,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND is_active = TRUE
        AND (SELECT ok FROM guard) = 1;
    `,
  });
}

export default setUpiSettingPrimary;
