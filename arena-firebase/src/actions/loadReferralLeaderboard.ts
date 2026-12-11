import { action } from '@uibakery/data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function loadReferralLeaderboard() {
  return action('loadReferralLeaderboard', 'FIREBASE', {});
}

export default loadReferralLeaderboard;
