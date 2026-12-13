import { action } from '@arena/firebase-data';

function reviewDailyQuestClaim() {
  return action('reviewDailyQuestClaim', 'SQL', {
    datasourceName: 'Arena League DB',
    query: 'SELECT 1 WHERE 1 = 0;',
  });
}

export default reviewDailyQuestClaim;
