<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;
class AdminTournaments extends ResourceController
{
    protected $format='json';
    public function cancel($id)
    {
        $actor=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        if($this->request->getHeaderLine('X-Arena-Authenticated-Role')!=='admin') return $this->failForbidden('Administrator access required.');
        $db=db_connect(); $db->transBegin();
        try {
            $t=$db->query('SELECT * FROM tournaments WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$t) { $db->transRollback(); return $this->failNotFound('Tournament not found.'); }
            if($t['status']==='cancelled') { $db->transRollback(); return $this->respond(['success'=>true,'message'=>'Tournament already cancelled.']); }
            $regs=$db->query("SELECT * FROM tournament_registrations WHERE tournament_id=? AND status IN ('registered','checked_in') FOR UPDATE",[(int)$id])->getResultArray();
            $refunded=0;
            foreach($regs as $reg) {
                $fee=(int)$reg['entry_fee_paise'];
                if($fee>0) {
                    $w=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$reg['user_id']])->getRowArray();
                    if(!$w) throw new \RuntimeException('Wallet missing for registered player');
                    $idem='cancel-refund:'.(int)$id.':'.(int)$reg['user_id'];
                    if(!$db->table('wallet_ledger')->where('idempotency_key',$idem)->countAllResults()) {
                        $balance=(int)$w['balance_paise']+$fee;
                        $db->table('wallet_accounts')->where('id',$w['id'])->update(['balance_paise'=>$balance]);
                        $db->table('wallet_ledger')->insert(['wallet_account_id'=>$w['id'],'user_id'=>$reg['user_id'],'entry_type'=>'tournament_refund','amount_paise'=>$fee,'balance_after_paise'=>$balance,'reference_type'=>'tournament','reference_id'=>(int)$id,'idempotency_key'=>$idem,'description'=>'Automatic refund for cancelled tournament']);
                        $refunded++;
                    }
                }
                $db->table('tournament_registrations')->where('id',$reg['id'])->update(['status'=>$fee>0?'refunded':'cancelled']);
            }
            $db->table('tournaments')->where('id',(int)$id)->update(['status'=>'cancelled','registered_count'=>0]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'tournament.cancel_and_refund','entity_type'=>'tournament','entity_id'=>(int)$id,'metadata'=>json_encode(['refund_count'=>$refunded])]);
            if($db->transStatus()===false) throw new \RuntimeException('Cancellation transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'refund_count'=>$refunded,'message'=>'Tournament cancelled; eligible entry fees refunded.']);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Tournament cancellation failed: '.$e->getMessage());
            return $this->failServerError('Could not cancel tournament and refund players.');
        }
    }
}
