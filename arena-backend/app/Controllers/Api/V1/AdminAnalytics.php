<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class AdminAnalytics extends ResourceController
{
    protected $format = 'json';

    public function overview()
    {
        $role = $this->request->getHeaderLine('X-Arena-Authenticated-Role');
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        if ($role !== 'admin') {
            if ($role !== 'staff') return $this->failForbidden('Dashboard permission required.');
            $db = db_connect();
            $active = $db->table('staff_members')->where('user_id', $uid)->where('status', 'active')->countAllResults() > 0;
            $grant = $db->table('staff_permissions')->where('staff_user_id', $uid)->where('permission_key', 'dashboard')->countAllResults() > 0;
            if (!$active || !$grant) return $this->failForbidden('Dashboard permission required.');
        }

        $row = db_connect()->query(
            "SELECT
                (SELECT COUNT(*) FROM tournaments WHERE status IN ('live','upcoming')) AS active_tournaments,
                (SELECT COUNT(*) FROM player_profiles) AS total_players,
                (SELECT (SELECT COUNT(*) FROM deposit_requests WHERE status='pending')+(SELECT COUNT(*) FROM withdrawal_requests WHERE status='pending')) AS pending_wallet_requests,
                (SELECT COALESCE(SUM(net_amount_paise),0) FROM deposit_requests WHERE status='approved') AS total_deposits_paise,
                (SELECT COUNT(*) FROM tournament_registrations) AS total_registrations,
                (SELECT COUNT(*) FROM community_posts WHERE status='published') AS total_community_posts,
                (SELECT COUNT(*) FROM polls WHERE status='active') AS active_polls,
                (SELECT COUNT(*) FROM giveaways WHERE status='active') AS active_giveaways,
                (SELECT COUNT(*) FROM affiliate_videos WHERE status='pending') AS pending_affiliate_videos,
                (SELECT COUNT(*) FROM partner_program_applications WHERE status='pending') AS pending_partner_applications"
        )->getRowArray();

        return $this->respond(['overview' => $row]);
    }
}
