import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function loadYoutubeKeyStatus() {
  return action('loadYoutubeKeyStatus', 'FIREBASE', {});
}

export default loadYoutubeKeyStatus;
