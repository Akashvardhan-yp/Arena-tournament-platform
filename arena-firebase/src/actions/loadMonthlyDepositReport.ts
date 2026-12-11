import { action } from '@arena/firebase-data';

// Admin report: per-player deposit totals for a given calendar month
// (approved deposits only), including deposit count and manual UPI vs
// gateway split, ordered by highest total first.
function loadMonthlyDepositReport() {
  return action('loadMonthlyDepositReport', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.id AS player_id,
        p.username,
        p.user_email,
        COUNT(*) AS deposit_count,
        COALESCE(SUM(w.amount), 0) AS total_deposited,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'manual_upi'), 0) AS total_manual_upi,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'gateway' OR w.deposit_method IS NULL), 0) AS total_gateway,
        MAX(w.created_at) AS last_deposit_at,
        COUNT(*) OVER() AS total_count
      FROM wallet_transactions w
      JOIN player_profiles p ON p.id = w.player_id
      WHERE w.type = 'deposit'
        AND w.status = 'approved'
        AND w.created_at >= DATE_TRUNC('month', {{params.monthStart}}::date)
        AND w.created_at < DATE_TRUNC('month', {{params.monthStart}}::date) + INTERVAL '1 month'
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      GROUP BY p.id, p.username, p.user_email
      ORDER BY total_deposited DESC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadMonthlyDepositReport;
