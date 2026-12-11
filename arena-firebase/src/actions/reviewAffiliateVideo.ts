import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function reviewAffiliateVideo() {
  return action('reviewAffiliateVideo', 'FIREBASE', {});
}

export default reviewAffiliateVideo;
