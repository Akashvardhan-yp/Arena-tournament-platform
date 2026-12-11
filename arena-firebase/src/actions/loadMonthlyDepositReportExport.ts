import { action } from '@arena/firebase-data';

// Full (unpaginated) per-player deposit totals for a given calendar month,
// used only for CSV export from the admin monthly deposit report.
function loadMonthlyDepositReportExport() {
  return action('loadMonthlyDepositReportExport', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        p.username,
        p.user_email,
        COUNT(*) AS deposit_count,
        COALESCE(SUM(w.amount), 0) AS total_deposited,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'manual_upi'), 0) AS total_manual_upi,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'gateway' OR w.deposit_method IS NULL), 0) AS total_gateway,
        MAX(w.created_at) AS last_deposit_at
      FROM wallet_transactions w
      JOIN player_profiles p ON p.id = w.player_id
      WHERE w.type = 'deposit'
        AND w.status = 'approved'
        AND w.created_at >= DATE_TRUNC('month', {{params.monthStart}}::date)
        AND w.created_at < DATE_TRUNC('month', {{params.monthStart}}::date) + INTERVAL '1 month'
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
      GROUP BY p.id, p.username, p.user_email
      ORDER BY total_deposited DESC;
    `,
  });
}

export default loadMonthlyDepositReportExport;
