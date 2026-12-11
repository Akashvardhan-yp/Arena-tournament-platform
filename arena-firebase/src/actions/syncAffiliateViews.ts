import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function syncAffiliateViews() {
  return action('syncAffiliateViews', 'FIREBASE', {});
}

export default syncAffiliateViews;
