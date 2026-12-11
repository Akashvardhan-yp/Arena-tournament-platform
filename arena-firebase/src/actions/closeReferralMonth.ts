import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function closeReferralMonth() {
  return action('closeReferralMonth', 'FIREBASE', {});
}

export default closeReferralMonth;
