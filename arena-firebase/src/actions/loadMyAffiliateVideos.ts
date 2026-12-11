import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function loadMyAffiliateVideos() {
  return action('loadMyAffiliateVideos', 'FIREBASE', {});
}

export default loadMyAffiliateVideos;
