<?php
namespace App\Controllers\Api\V1;
use App\Libraries\WalletLedgerService;
use CodeIgniter\RESTful\ResourceController;
class AdminTournaments extends ResourceController
{
    protected $format = 'json';
    public function cancel($id)
    {
        $actor = (int) $this->request->getHeaderLine('X-Arena-Authenticated-User');
        if ($this->request->getHeaderLine('X-Arena-Authenticated-Role') !== 'admin') return $this->failForbidden('Administrator access required.');
        $db = db_connect();
        $db->transBegin();
        try {
            $t = $db->query('SELECT * FROM tournaments WHERE id = ? FOR UPDATE', [(int)$id])->getRowArray();
            if (!$t) { $db->transRollback(); return $this->failNotFound('Tournament not found.'); }
            if ($t['status'] === 'cancelled') { $db->transRollback(); return $this->respond(['success'=>true,'message'=>'Tournament already cancelled.']); }
            if ($t['status'] === 'completed') { $db->transRollback(); return $this->fail('Completed tournaments cannot be cancelled.', 409); }
            $regs = $db->query("SELECT * FROM tournament_registrations WHERE tournament_id = ? AND status IN ('registered','checked_in') FOR UPDATE", [(int)$id])->getResultArray();
            $count = 0;
            foreach ($regs as $reg) {
                $fee = (int)$reg['entry_fee_paise'];
                if ($fee > 0) {
                    $key = hash('sha256', 'cancel-refund:' . (int)$id . ':' . (int)$reg['user_id']);
                    if (WalletLedgerService::refundTournamentEntry($db, $reg, (int)$id, $key)) $count++;
                    $status = 'refunded';
                } else {
                    $status = 'cancelled';
                }
                $db->table('tournament_registrations')->where('id', $reg['id'])->update(['status'=>$status]);
            }
            $db->table('tournaments')->where('id', (int)$id)->update(['status'=>'cancelled','registered_count'=>0]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'tournament.cancel_and_refund','entity_type'=>'tournament','entity_id'=>(int)$id,'metadata'=>json_encode(['refund_count'=>$count])]);
            if ($db->transStatus() === false) throw new \RuntimeException('Cancellation transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'refund_count'=>$count,'message'=>'Tournament cancelled; eligible balances restored.']);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Tournament cancellation failed: ' . $e->getMessage());
            return $this->failServerError('Could not complete tournament cancellation.');
        }
    }
}
