import { action } from '@uibakery/data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function loadEconomySettings() {
  return action('loadEconomySettings', 'FIREBASE', {});
}

export default loadEconomySettings;
