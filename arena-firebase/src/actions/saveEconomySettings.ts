import { action } from '@uibakery/data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function saveEconomySettings() {
  return action('saveEconomySettings', 'FIREBASE', {});
}

export default saveEconomySettings;
