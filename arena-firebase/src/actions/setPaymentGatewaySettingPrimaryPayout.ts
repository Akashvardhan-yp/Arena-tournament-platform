import { action } from '@arena/firebase-data';

// Marks a single active, payout-capable gateway as the Primary Payout
// gateway, demoting any previous primary payout gateway in the same
// transaction so exactly one exists. Independent from the deposit
// Primary flag, letting deposits and payouts route through different
// gateways.
function setPaymentGatewaySettingPrimaryPayout() {
  return action('setPaymentGatewaySettingPrimaryPayout', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      demoted AS (
        UPDATE payment_gateway_settings SET is_primary_payout = FALSE, updated_at = NOW()
        WHERE is_primary_payout = TRUE AND id != {{params.id}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      )
      UPDATE payment_gateway_settings SET
        is_primary_payout = TRUE,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND is_active = TRUE
        AND supports_payouts = TRUE
        AND (SELECT ok FROM guard) = 1;
    `,
  });
}

export default setPaymentGatewaySettingPrimaryPayout;
