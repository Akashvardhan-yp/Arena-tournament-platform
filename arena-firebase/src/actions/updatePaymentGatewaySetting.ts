import { action } from '@arena/firebase-data';

// Updating a gateway key to Primary or Primary Payout demotes any other
// key currently holding that flag in the same transaction, keeping
// exactly one primary deposit gateway and one primary payout gateway.
function updatePaymentGatewaySetting() {
  return action('updatePaymentGatewaySetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      demoted AS (
        UPDATE payment_gateway_settings SET is_primary = FALSE, updated_at = NOW()
        WHERE {{params.isPrimary}}::boolean AND is_primary = TRUE AND id != {{params.id}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      demoted_payout AS (
        UPDATE payment_gateway_settings SET is_primary_payout = FALSE, updated_at = NOW()
        WHERE {{params.isPrimaryPayout}}::boolean AND is_primary_payout = TRUE AND id != {{params.id}}::int
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      )
      UPDATE payment_gateway_settings SET
        gateway_name = {{params.gatewayName}},
        provider = {{params.provider}},
        api_key = {{params.apiKey}},
        api_secret = {{params.apiSecret}},
        mode = {{params.mode}},
        is_primary = {{params.isPrimary}}::boolean,
        sort_order = {{params.sortOrder}}::int,
        supports_deposits = {{params.supportsDeposits}}::boolean,
        supports_payouts = {{params.supportsPayouts}}::boolean,
        is_primary_payout = {{params.isPrimaryPayout}}::boolean,
        extra_config = {{params.extraConfig}}::jsonb,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (SELECT ok FROM guard) = 1;
    `,
  });
}

export default updatePaymentGatewaySetting;
