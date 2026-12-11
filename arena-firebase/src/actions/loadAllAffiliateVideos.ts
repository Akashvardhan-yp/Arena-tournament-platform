import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function loadAllAffiliateVideos() {
  return action('loadAllAffiliateVideos', 'FIREBASE', {});
}

export default loadAllAffiliateVideos;
