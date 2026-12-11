import { action } from '@arena/firebase-data';

// Lists wallet requests for admin review. For withdrawal rows, also
// surfaces the player's matches played since their last approved deposit,
// the matches required for that deposit's tier, and the amount currently
// eligible under the 30% deposit cap, so admins can verify requests at a
// glance without leaving this screen.
function loadAllWalletRequests() {
  return action('loadAllWalletRequests', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH last_deposits AS (
        SELECT DISTINCT ON (player_id) player_id, amount, created_at
        FROM wallet_transactions
        WHERE type = 'deposit' AND status = 'approved'
        ORDER BY player_id, created_at DESC
      ),
      deposit_totals AS (
        SELECT player_id, COALESCE(SUM(amount), 0) AS total_deposited
        FROM wallet_transactions
        WHERE type = 'deposit' AND status = 'approved'
        GROUP BY player_id
      ),
      paid_regs AS (
        SELECT player_id, tournament_id FROM registrations WHERE amount_paid > 0
      ),
      matches_since AS (
        SELECT p.id AS player_id, COUNT(*) AS cnt
        FROM player_profiles p
        LEFT JOIN last_deposits ld ON ld.player_id = p.id
        LEFT JOIN paid_regs pr ON pr.player_id = p.id
        LEFT JOIN matches m ON m.tournament_id = pr.tournament_id
          AND m.status = 'completed'
          AND (m.player_a_id = p.id OR m.player_b_id = p.id)
          AND m.updated_at > COALESCE(ld.created_at, '-infinity'::timestamptz)
        GROUP BY p.id
      )
      SELECT
        w.*,
        p.username,
        p.user_email,
        ms.cnt AS matches_since_deposit,
        CASE
          WHEN ld.amount IS NULL THEN 0
          WHEN ld.amount <= 50 THEN 2
          WHEN ld.amount <= 100 THEN 3
          WHEN ld.amount <= 200 THEN 4
          WHEN ld.amount <= 250 THEN 5
          WHEN ld.amount <= 500 THEN 5
          WHEN ld.amount <= 1000 THEN 7
          ELSE 10
        END AS required_matches,
        FLOOR(COALESCE(dt.total_deposited, 0) * 0.3)::numeric AS max_withdrawable_now
      FROM wallet_transactions w
      JOIN player_profiles p ON p.id = w.player_id
      LEFT JOIN last_deposits ld ON ld.player_id = w.player_id
      LEFT JOIN deposit_totals dt ON dt.player_id = w.player_id
      LEFT JOIN matches_since ms ON ms.player_id = w.player_id
      WHERE
        (COALESCE({{params.status}}, '') = '' OR w.status = {{params.status}})
        AND (w.status != 'approved' OR w.updated_at >= NOW() - INTERVAL '3 day')
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      ORDER BY w.created_at DESC
      LIMIT 300;
    `,
  });
}

export default loadAllWalletRequests;
