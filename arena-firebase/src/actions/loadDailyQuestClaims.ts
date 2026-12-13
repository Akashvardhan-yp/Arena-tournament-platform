import { action } from '@arena/firebase-data';

function loadDailyQuestClaims() {
  return action('loadDailyQuestClaims', 'SQL', {
    datasourceName: 'Arena League DB',
    query: 'SELECT 1 WHERE 1 = 0;',
  });
}

export default loadDailyQuestClaims;
