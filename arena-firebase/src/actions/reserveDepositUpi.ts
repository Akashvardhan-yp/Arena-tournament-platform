import { action } from '@arena/firebase-data';

// Selects which UPI ID is shown for the next deposit, honoring the admin's
// rotation setting: when rotate_usage is ON, active UPI IDs rotate using
// least-recently-used balancing. When OFF, only the single UPI ID marked
// Primary is used. Bumps usage_count/last_used_at on the picked UPI ID so
// rotation fairness stays visible to admins. Mirrors reserveDepositGateway.
function reserveDepositUpi() {
  return action('reserveDepositUpi', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH rotation AS (
        SELECT COALESCE((SELECT rotate_usage FROM upi_rotation_settings ORDER BY id ASC LIMIT 1), TRUE) AS rotate_usage
      ),
      picked AS (
        SELECT id FROM upi_payment_settings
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
      UPDATE upi_payment_settings SET
        usage_count = usage_count + 1,
        last_used_at = NOW()
      WHERE id = (SELECT id FROM picked)
      RETURNING id, upi_id;
    `,
  });
}

export default reserveDepositUpi;
