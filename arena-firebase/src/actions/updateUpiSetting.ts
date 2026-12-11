import { action } from '@arena/firebase-data';

function updateUpiSetting() {
  return action('updateUpiSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE upi_payment_settings SET
        upi_id = {{params.upiId}},
        label = {{params.label}},
        sort_order = {{params.sortOrder}}::int,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateUpiSetting;
