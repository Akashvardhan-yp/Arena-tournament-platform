import { action } from '@uibakery/data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function saveYoutubeApiKey() {
  return action('saveYoutubeApiKey', 'FIREBASE', {});
}

export default saveYoutubeApiKey;
