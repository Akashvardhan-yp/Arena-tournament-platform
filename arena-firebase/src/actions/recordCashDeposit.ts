import { action } from '@arena/firebase-data';

// Cash is credited only when an administrator records receipt of physical cash.
// The trusted callable performs the atomic wallet + ledger write.
function recordCashDeposit() {
  return action('recordCashDeposit', 'FIREBASE', {});
}
export default recordCashDeposit;
