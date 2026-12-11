import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function submitAffiliateVideo() {
  return action('submitAffiliateVideo', 'FIREBASE', {});
}

export default submitAffiliateVideo;
