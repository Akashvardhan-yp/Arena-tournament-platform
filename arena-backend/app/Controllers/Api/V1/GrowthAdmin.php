<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class GrowthAdmin extends ResourceController
{
    protected $format = 'json';

    public function closeReferralMonth()
    {
        $admin = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        if ($this->request->getHeaderLine('X-Arena-Authenticated-Role') !== 'admin' || $admin < 1) {
            return $this->failForbidden('Owner administrator access required.');
        }
        if (!\\App\\Libraries\\MoneyFeaturePolicy::isEnabled()) {
            return $this->fail('Referral cash rewards are disabled until legal and provider approval.', 403);
        }
        $month = trim((string)(($this->request->getJSON(true) ?? [])['month'] ?? ''));
        if (!preg_match('/^\d{4}-\d{2}$/', $month)) return $this->failValidationErrors('Month must use YYYY-MM format.');
        $start = $month . '-01 00:00:00';
        $end = date('Y-m-d H:i:s', strtotime($start . ' +1 month'));
        if ($end > date('Y-m-01 00:00:00')) return $this->failValidationErrors('Only a completed calendar month can be closed.');

        $db = db_connect();
        $economy = $db->table('economy_settings')->where('id', 1)->get()->getRowArray();
        $minimum = (int)($economy['referral_qualifying_deposit_paise'] ?? 5000);
        $reward = (int)($economy['referral_reward_paise'] ?? 0);
        $db->transBegin();
        $qualified = 0; $paid = 0; $totalPaid = 0;
        try {
            $referrals = $db->query(
                "SELECT r.*,rp.user_id AS referrer_user_id
                 FROM referrals r
                 JOIN player_profiles rp ON rp.id=r.referrer_player_id
                 JOIN player_profiles pp ON pp.id=r.referred_player_id
                 WHERE r.status='pending' AND r.created_at<?
                 ORDER BY r.id ASC FOR UPDATE",
                [$end]
            )->getResultArray();
            foreach ($referrals as $referral) {
                $deposit = $db->query(
                    "SELECT id FROM deposit_requests
                     WHERE user_id=? AND status='approved' AND net_amount_paise>=?
                       AND created_at>=? AND created_at<?
                     ORDER BY created_at ASC LIMIT 1",
                    [(int)$referral['referred_user_id'], $minimum, $start, $end]
                )->getRowArray();
                if (!$deposit) continue;
                $qualified++;
                if ($reward < 1) {
                    $db->table('referrals')->where('id', (int)$referral['id'])->update([
                        'status'=>'qualified','qualified_month'=>$month,'qualified_at'=>date('Y-m-d H:i:s')
                    ]);
                    continue;
                }
                $wallet = $db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE', [(int)$referral['referrer_user_id']])->getRowArray();
                if (!$wallet || $wallet['status'] !== 'active') continue;
                $newWinnings = (int)$wallet['winnings_paise'] + $reward;
                $balance = (int)$wallet['deposit_paise'] + $newWinnings + (int)$wallet['bonus_paise'];
                $db->table('wallet_accounts')->where('id', $wallet['id'])->update(['winnings_paise'=>$newWinnings]);
                $db->table('wallet_ledger')->insert([
                    'wallet_account_id'=>$wallet['id'],'user_id'=>(int)$referral['referrer_user_id'],
                    'entry_type'=>'admin_adjustment','amount_paise'=>$reward,'balance_after_paise'=>$balance,
                    'deposit_delta_paise'=>0,'winnings_delta_paise'=>$reward,'bonus_delta_paise'=>0,
                    'reference_type'=>'referral_reward','reference_id'=>(int)$referral['id'],
                    'idempotency_key'=>'referral:'.(int)$referral['id'].':'.$month,
                    'description'=>'Qualified referral reward for '.$month
                ]);
                $db->table('referrals')->where('id', (int)$referral['id'])->update([
                    'status'=>'rewarded','qualified_month'=>$month,'qualified_at'=>date('Y-m-d H:i:s'),
                    'reward_paise'=>$reward,'rewarded_at'=>date('Y-m-d H:i:s')
                ]);
                $db->table('player_profiles')->where('id', (int)$referral['referrer_player_id'])
                    ->set('referral_earnings_paise', 'referral_earnings_paise+'.$reward, false)->update();
                $db->table('notifications')->insert([
                    'player_id'=>(int)$referral['referrer_player_id'],'title'=>'Referral reward credited',
                    'message'=>'₹'.number_format($reward/100,2).' was credited for a qualified referral.','type'=>'success'
                ]);
                $paid++; $totalPaid += $reward;
            }
            if ($db->transStatus() === false) throw new \RuntimeException('Referral month close transaction failed.');
            $db->table('audit_logs')->insert([
                'actor_user_id'=>$admin,'action'=>'referrals.month.close','entity_type'=>'referral_month',
                'entity_id'=>0,'metadata'=>json_encode(['month'=>$month,'qualified'=>$qualified,'paid'=>$paid,'total_paid_paise'=>$totalPaid])
            ]);
            $db->transCommit();
            return $this->respond(['success'=>true,'month'=>$month,'qualified'=>$qualified,'rewarded'=>$paid,'total_paid_paise'=>$totalPaid]);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Referral month close failed: '.$e->getMessage());
            return $this->failServerError('Could not close referral month.');
        }
    }
}
