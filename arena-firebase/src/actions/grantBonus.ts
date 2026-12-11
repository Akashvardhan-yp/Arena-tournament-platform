import { action } from '@uibakery/data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function grantBonus() {
  return action('grantBonus', 'FIREBASE', {});
}

export default grantBonus;
