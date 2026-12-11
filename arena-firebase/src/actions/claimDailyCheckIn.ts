import { action } from '@arena/firebase-data';

function claimDailyCheckIn() {
  return action('claimDailyCheckIn', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH already_checked_in AS (
        SELECT 1 FROM daily_quests
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND quest_date = CURRENT_DATE
          AND checked_in = TRUE
      ),
      upserted AS (
        INSERT INTO daily_quests (player_id, quest_date, checked_in, checkin_streak)
        VALUES (
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          CURRENT_DATE,
          TRUE,
          1 + COALESCE((
            SELECT checkin_streak FROM daily_quests
            WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
              AND quest_date = CURRENT_DATE - INTERVAL '1 day'
              AND checked_in = TRUE
          ), 0)
        )
        ON CONFLICT (player_id, quest_date)
        DO UPDATE SET
          checked_in = TRUE,
          checkin_streak = CASE WHEN daily_quests.checked_in THEN daily_quests.checkin_streak ELSE EXCLUDED.checkin_streak END,
          updated_at = NOW()
        RETURNING id
      ),
      awarded AS (
        INSERT INTO coin_transactions (player_id, type, amount, reference_note, expires_at)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'checkin', 10, 'Daily check-in', NOW() + INTERVAL '28 days'
        WHERE NOT EXISTS (SELECT 1 FROM already_checked_in)
        RETURNING id
      )
      SELECT * FROM daily_quests WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND quest_date = CURRENT_DATE;
    `,
  });
}

export default claimDailyCheckIn;
