import { action } from '@arena/firebase-data';

function createUpiSetting() {
  return action('createUpiSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO upi_payment_settings (upi_id, label, sort_order, created_by, updated_by)
      SELECT {{params.upiId}}, {{params.label}}, {{params.sortOrder}}::int, {{ user.email }}, {{ user.email }}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createUpiSetting;
