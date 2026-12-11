import { action } from '@arena/firebase-data';

// Overall totals for the monthly deposit report header, independent of
// pagination, so admins see a full-month summary at a glance.
function loadMonthlyDepositReportSummary() {
  return action('loadMonthlyDepositReportSummary', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        COUNT(DISTINCT w.player_id) AS depositor_count,
        COUNT(*) AS deposit_count,
        COALESCE(SUM(w.amount), 0) AS total_deposited,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'manual_upi'), 0) AS total_manual_upi,
        COALESCE(SUM(w.amount) FILTER (WHERE w.deposit_method = 'gateway' OR w.deposit_method IS NULL), 0) AS total_gateway
      FROM wallet_transactions w
      WHERE w.type = 'deposit'
        AND w.status = 'approved'
        AND w.created_at >= DATE_TRUNC('month', {{params.monthStart}}::date)
        AND w.created_at < DATE_TRUNC('month', {{params.monthStart}}::date) + INTERVAL '1 month'
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadMonthlyDepositReportSummary;
