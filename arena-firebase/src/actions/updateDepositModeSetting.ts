import { action } from '@arena/firebase-data';

function updateDepositModeSetting() {
  return action('updateDepositModeSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE deposit_mode_settings SET
        deposit_mode = {{params.depositMode}},
        updated_by = {{ user.email }},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateDepositModeSetting;
