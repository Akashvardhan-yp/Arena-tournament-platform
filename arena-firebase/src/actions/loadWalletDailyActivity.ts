import { action } from '@arena/firebase-data';

function loadWalletDailyActivity() {
  return action('loadWalletDailyActivity', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH days AS (
        SELECT generate_series(CURRENT_DATE - INTERVAL '6 day', CURRENT_DATE, INTERVAL '1 day')::date AS day
      )
      SELECT
        days.day,
        COALESCE(SUM(w.amount), 0) AS total_amount
      FROM days
      LEFT JOIN wallet_transactions w
        ON w.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
        AND w.created_at::date = days.day
      GROUP BY days.day
      ORDER BY days.day;
    `,
  });
}

export default loadWalletDailyActivity;
