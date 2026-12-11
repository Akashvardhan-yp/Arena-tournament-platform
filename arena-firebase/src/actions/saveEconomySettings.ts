import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function saveEconomySettings() {
  return action('saveEconomySettings', 'FIREBASE', {});
}

export default saveEconomySettings;
