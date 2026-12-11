import { action } from '@arena/firebase-data';

function loadDailyQuest() {
  return action('loadDailyQuest', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH today AS (
        SELECT * FROM daily_quests
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND quest_date = CURRENT_DATE
      ),
      joins_today AS (
        SELECT COUNT(*)::int AS cnt FROM registrations
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND registered_at::date = CURRENT_DATE
      ),
      wins_today AS (
        SELECT COUNT(*)::int AS cnt FROM match_results mr
        JOIN matches m ON m.id = mr.match_id
        WHERE mr.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND mr.rank_position <= 3
          AND m.updated_at::date = CURRENT_DATE
      ),
      kills_today AS (
        SELECT COALESCE(SUM(mr.kills), 0)::int AS cnt FROM match_results mr
        JOIN matches m ON m.id = mr.match_id
        WHERE mr.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND m.updated_at::date = CURRENT_DATE
      ),
      last_checkin AS (
        SELECT checkin_streak FROM daily_quests
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND checked_in = TRUE
        ORDER BY quest_date DESC LIMIT 1
      ),
      balance AS (
        SELECT COALESCE(SUM(amount), 0)::int AS coin_balance FROM coin_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND (amount < 0 OR expires_at IS NULL OR expires_at > NOW())
      )
      SELECT
        COALESCE(t.checked_in, FALSE) AS checked_in,
        COALESCE(t.checkin_streak, COALESCE(lc.checkin_streak, 0)) AS checkin_streak,
        COALESCE(t.claimed, FALSE) AS claimed,
        jt.cnt AS join_count,
        wt.cnt AS win_count,
        kt.cnt AS kill_count,
        b.coin_balance AS coin_balance
      FROM joins_today jt, wins_today wt, kills_today kt, balance b
      LEFT JOIN today t ON TRUE
      LEFT JOIN last_checkin lc ON TRUE;
    `,
  });
}

export default loadDailyQuest;
