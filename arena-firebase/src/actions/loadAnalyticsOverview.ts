import { action } from '@arena/firebase-data';

function loadAnalyticsOverview() {
  return action('loadAnalyticsOverview', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM (
SELECT
        (SELECT COUNT(*) FROM tournaments WHERE status IN ('live', 'upcoming')) AS active_tournaments,
        (SELECT COUNT(*) FROM player_profiles) AS total_players,
        (SELECT COUNT(*) FROM wallet_transactions WHERE status = 'pending') AS pending_wallet_requests,
        (SELECT COALESCE(SUM(amount), 0) FROM wallet_transactions WHERE status = 'approved' AND type = 'deposit') AS total_deposits,
        (SELECT COUNT(*) FROM registrations) AS total_registrations,
        (SELECT COUNT(*) FROM community_posts) AS total_community_posts,
        (SELECT COUNT(*) FROM polls WHERE status = 'active') AS active_polls,
        (SELECT COUNT(*) FROM giveaways WHERE status = 'active') AS active_giveaways
      ) AS admin_data
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default loadAnalyticsOverview;
