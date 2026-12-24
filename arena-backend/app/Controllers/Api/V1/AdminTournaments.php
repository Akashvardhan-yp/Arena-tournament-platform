<?php
namespace App\Controllers\Api\V1;
use App\Libraries\WalletLedgerService;
use CodeIgniter\RESTful\ResourceController;
class AdminTournaments extends ResourceController
{
    protected $format = 'json';
    private function actorId(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','tournament')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }

    public function cancel($id)
    {
        $actor = $this->actorId();
        if (!$actor) return $this->failForbidden('Tournament permission required.');
        $db = db_connect();
        $db->transBegin();
        try {
            $t = $db->query('SELECT * FROM tournaments WHERE id = ? FOR UPDATE', [(int)$id])->getRowArray();
            if (!$t) { $db->transRollback(); return $this->failNotFound('Tournament not found.'); }
            if ($t['status'] === 'cancelled') { $db->transRollback(); return $this->respond(['success'=>true,'message'=>'Tournament already cancelled.']); }
            if ($t['status'] === 'completed') { $db->transRollback(); return $this->fail('Completed tournaments cannot be cancelled.', 409); }
            $regs = $db->query("SELECT * FROM tournament_registrations WHERE tournament_id = ? AND status NOT IN ('refunded','cancelled') FOR UPDATE", [(int)$id])->getResultArray();
            $count = 0;
            $coinRefundCount = 0;
            foreach ($regs as $reg) {
                $didRefund = false;
                $fee = (int)$reg['entry_fee_paise'];
                if ($fee > 0) {
                    $key = hash('sha256', 'cancel-refund:' . (int)$id . ':' . (int)$reg['user_id']);
                    $didRefund = WalletLedgerService::refundTournamentEntry($db, $reg, (int)$id, $key) || $didRefund;
                }
                $coins = (int)($reg['entry_coins_spent'] ?? 0);
                if ($coins > 0) {
                    $profile = $db->table('player_profiles')->select('id')->where('user_id',(int)$reg['user_id'])->get()->getRowArray();
                    if (!$profile) throw new \RuntimeException('Player profile missing for tournament coin refund.');
                    $db->table('coin_transactions')->insert([
                        'player_id'=>(int)$profile['id'],'type'=>'tournament_refund','amount'=>$coins,
                        'reference_note'=>'Refund for cancelled tournament '.$t['title'],'tournament_id'=>(int)$id,
                        'expires_at'=>date('Y-m-d H:i:s',time()+28*86400),
                    ]);
                    $coinRefundCount++;
                    $didRefund = true;
                }
                if ($didRefund) $count++;
                $db->table('tournament_registrations')->where('id', $reg['id'])->update(['status'=>$didRefund?'refunded':'cancelled']);
            }
            $db->table('tournaments')->where('id', (int)$id)->update(['status'=>'cancelled','registered_count'=>0]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'tournament.cancel_and_refund','entity_type'=>'tournament','entity_id'=>(int)$id,'metadata'=>json_encode(['refund_count'=>$count,'coin_refund_count'=>$coinRefundCount])]);
            if ($db->transStatus() === false) throw new \RuntimeException('Cancellation transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'refund_count'=>$count,'refunded'=>$count,'skipped'=>max(0,count($regs)-$count),'coin_refund_count'=>$coinRefundCount,'message'=>'Tournament cancelled; eligible wallet and coin balances restored.']);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Tournament cancellation failed: ' . $e->getMessage());
            return $this->failServerError('Could not complete tournament cancellation.');
        }
    }
}
