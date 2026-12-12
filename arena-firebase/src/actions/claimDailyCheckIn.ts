import { action } from '@arena/firebase-data';

function claimDailyCheckIn() {
  return action('claimDailyCheckIn', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH player AS (
        SELECT id FROM player_profiles WHERE user_email = {{ user.email }} LIMIT 1
      ),
      upserted AS (
        INSERT INTO daily_quests (player_id, quest_date, checked_in, checkin_streak)
        SELECT
          p.id,
          CURRENT_DATE,
          TRUE,
          1 + COALESCE((
            SELECT checkin_streak FROM daily_quests
            WHERE player_id = p.id
              AND quest_date = CURRENT_DATE - INTERVAL '1 day'
              AND checked_in = TRUE
          ), 0)
        FROM player p
        ON CONFLICT (player_id, quest_date)
        DO UPDATE SET
          checked_in = TRUE,
          checkin_streak = CASE
            WHEN daily_quests.checked_in THEN daily_quests.checkin_streak
            ELSE EXCLUDED.checkin_streak
          END,
          updated_at = NOW()
        WHERE daily_quests.checked_in = FALSE
        RETURNING player_id
      ),
      awarded AS (
        INSERT INTO coin_transactions (player_id, type, amount, reference_note, expires_at)
        SELECT player_id, 'checkin', 10, 'Daily check-in', NOW() + INTERVAL '28 days'
        FROM upserted
        RETURNING id
      )
      SELECT dq.*
      FROM daily_quests dq
      JOIN player p ON p.id = dq.player_id
      WHERE dq.quest_date = CURRENT_DATE;
    `,
  });
}

export default claimDailyCheckIn;
