import { action } from '@arena/firebase-data';

// Selects which payment gateway key services the next deposit, honoring the
// admin's rotation setting: when rotate_usage is ON, active keys rotate using
// least-recently-used balancing (mirrors reserveDepositUpi). When OFF, only
// the single key marked Primary is used. Bumps usage_count/last_used_at on
// the picked key so fairness stays visible to admins.
function reserveDepositGateway() {
  return action('reserveDepositGateway', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH rotation AS (
        SELECT COALESCE((SELECT rotate_usage FROM payment_gateway_rotation_settings ORDER BY id ASC LIMIT 1), FALSE) AS rotate_usage
      ),
      picked AS (
        SELECT id FROM payment_gateway_settings
        WHERE is_active = TRUE
          AND ((SELECT rotate_usage FROM rotation) = TRUE OR is_primary = TRUE)
        ORDER BY
          (SELECT rotate_usage FROM rotation) DESC,
          usage_count ASC,
          COALESCE(last_used_at, TO_TIMESTAMP(0)) ASC,
          id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE payment_gateway_settings SET
        usage_count = usage_count + 1,
        last_used_at = NOW()
      WHERE id = (SELECT id FROM picked)
      RETURNING id, gateway_name, mode;
    `,
  });
}

export default reserveDepositGateway;
