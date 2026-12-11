import { action } from '@arena/firebase-data';

function loadUpiRotationSetting() {
  return action('loadUpiRotationSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM upi_rotation_settings
      ORDER BY id ASC
      LIMIT 1;
    `,
  });
}

export default loadUpiRotationSetting;
