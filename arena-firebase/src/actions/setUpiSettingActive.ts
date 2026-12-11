import { action } from '@arena/firebase-data';

function setUpiSettingActive() {
  return action('setUpiSettingActive', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE upi_payment_settings SET
        is_active = {{params.isActive}}::boolean,
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default setUpiSettingActive;
