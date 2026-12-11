import { action } from '@arena/firebase-data';

// Loads the master deposit mode switch. deposit_mode = 'manual_upi' shows
// players the manual UPI approval flow; 'gateway' shows the automated
// payment gateway flow. Readable by any authenticated user since players
// need it to decide which deposit UI to render.
function loadDepositModeSetting() {
  return action('loadDepositModeSetting', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM deposit_mode_settings
      ORDER BY id ASC
      LIMIT 1;
    `,
  });
}

export default loadDepositModeSetting;
