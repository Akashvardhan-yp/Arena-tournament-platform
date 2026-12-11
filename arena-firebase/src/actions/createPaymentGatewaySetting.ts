import { action } from '@arena/firebase-data';

// Creating a gateway key as Primary (deposit) or Primary Payout demotes
// any other key currently holding that flag, so exactly one primary
// deposit gateway and one primary payout gateway exist at a time.
function createPaymentGatewaySetting() {
  return action('createPaymentGatewaySetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH guard AS (
        SELECT (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) AS ok
      ),
      demoted AS (
        UPDATE payment_gateway_settings SET is_primary = FALSE, updated_at = NOW()
        WHERE {{params.isPrimary}}::boolean AND is_primary = TRUE
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      ),
      demoted_payout AS (
        UPDATE payment_gateway_settings SET is_primary_payout = FALSE, updated_at = NOW()
        WHERE {{params.isPrimaryPayout}}::boolean AND is_primary_payout = TRUE
          AND (SELECT ok FROM guard) = 1
        RETURNING id
      )
      INSERT INTO payment_gateway_settings (
        gateway_name, provider, api_key, api_secret, mode, is_primary, sort_order,
        supports_deposits, supports_payouts, is_primary_payout, extra_config, created_by, updated_by
      )
      SELECT
        {{params.gatewayName}},
        {{params.provider}},
        {{params.apiKey}},
        {{params.apiSecret}},
        {{params.mode}},
        {{params.isPrimary}}::boolean,
        {{params.sortOrder}}::int,
        {{params.supportsDeposits}}::boolean,
        {{params.supportsPayouts}}::boolean,
        {{params.isPrimaryPayout}}::boolean,
        {{params.extraConfig}}::jsonb,
        {{ user.email }},
        {{ user.email }}
      WHERE (SELECT ok FROM guard) = 1;
    `,
  });
}

export default createPaymentGatewaySetting;
