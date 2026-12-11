import { action } from '@arena/firebase-data';

function loadLatestAppVersion() {
  return action('loadLatestAppVersion', 'FIREBASE', {});
}

export default loadLatestAppVersion;
