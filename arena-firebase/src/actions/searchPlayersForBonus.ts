import { action } from '@arena/firebase-data';

// Firebase-backed (see src/firebase/handlers/growth.ts)
function searchPlayersForBonus() {
  return action('searchPlayersForBonus', 'FIREBASE', {});
}

export default searchPlayersForBonus;
