import { action } from '@arena/firebase-data';

function claimDailyQuestReward() {
  return action('claimDailyQuestReward', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH eligible AS (
        SELECT dq.id FROM daily_quests dq
        WHERE dq.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND dq.quest_date = CURRENT_DATE
          AND dq.checked_in = TRUE
          AND dq.claimed = FALSE
          AND (
            SELECT COUNT(*) FROM registrations r
            WHERE r.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND r.registered_at::date = CURRENT_DATE
          ) >= 5
          AND (
            SELECT COUNT(*) FROM match_results mr
            JOIN matches m ON m.id = mr.match_id
            WHERE mr.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
              AND mr.rank_position <= 3
              AND m.updated_at::date = CURRENT_DATE
          ) >= 5
          AND (
            SELECT COALESCE(SUM(mr.kills), 0) FROM match_results mr
            JOIN matches m ON m.id = mr.match_id
            WHERE mr.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
              AND m.updated_at::date = CURRENT_DATE
          ) >= 15
      ),
      marked AS (
        UPDATE daily_quests SET claimed = TRUE, claimed_at = NOW(), updated_at = NOW()
        WHERE id IN (SELECT id FROM eligible)
        RETURNING id
      )
      INSERT INTO coin_transactions (player_id, type, amount, reference_note, expires_at)
      SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'win', 100, 'Daily Quest claim', NOW() + INTERVAL '28 days'
      WHERE EXISTS (SELECT 1 FROM marked)
      RETURNING *;
    `,
  });
}

export default claimDailyQuestReward;
