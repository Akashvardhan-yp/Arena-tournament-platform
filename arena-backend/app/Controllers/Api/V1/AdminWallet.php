<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class AdminWallet extends ResourceController
{
    protected $format='json';

    private function adminId(): int
    {
        if($this->request->getHeaderLine('X-Arena-Authenticated-Role')!=='admin') return 0;
        return (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
    }

    private function approverId(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','wallet_approvals')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }

    private function permissionActor(string $permission): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key',$permission)->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }

    public function reviewDeposit($id)
    {
        $admin=$this->permissionActor('wallet_approvals');
        if(!$admin) return $this->failForbidden('Administrator access required.');
        if(getenv('ARENA_LIVE_MONEY_ENABLED')!=='true') return $this->fail('Deposit settlement is disabled until legal and merchant approval.',403);
        $data=$this->request->getJSON(true)??[];
        $approve=($data['status']??'')==='approved';
        if(!$approve && ($data['status']??'')!=='rejected') return $this->failValidationErrors('Status must be approved or rejected.');
        $db=db_connect(); $db->transBegin();
        try {
            $deposit=$db->query('SELECT * FROM deposit_requests WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$deposit) { $db->transRollback(); return $this->failNotFound('Deposit request not found.'); }
            if($deposit['status']!=='pending') { $db->transRollback(); return $this->fail('Deposit request has already been reviewed.',409); }
            if($approve) {
                $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$deposit['user_id']])->getRowArray();
                if(!$wallet) throw new \RuntimeException('Wallet account not found');
                $net=(int)$deposit['net_amount_paise'];
                $newDeposit=(int)$wallet['deposit_paise']+$net;
                $total=$newDeposit+(int)$wallet['winnings_paise']+(int)$wallet['bonus_paise'];
                $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit]);
                $db->table('wallet_ledger')->insert([
                    'wallet_account_id'=>$wallet['id'],'user_id'=>$deposit['user_id'],'entry_type'=>'deposit',
                    'amount_paise'=>$net,'balance_after_paise'=>$total,'deposit_delta_paise'=>$net,
                    'winnings_delta_paise'=>0,'bonus_delta_paise'=>0,'reference_type'=>'deposit_request',
                    'reference_id'=>(int)$id,'idempotency_key'=>'da:'.(int)$id,'description'=>'Verified manual UPI deposit',
                ]);
            }
            $db->table('deposit_requests')->where('id',(int)$id)->update(['status'=>$approve?'approved':'rejected','reviewed_by'=>$admin,'reviewed_at'=>date('Y-m-d H:i:s')]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>$approve?'wallet.deposit.approve':'wallet.deposit.reject','entity_type'=>'deposit_request','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Deposit review transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>$approve?'approved':'rejected','credited_paise'=>$approve?(int)$deposit['net_amount_paise']:0]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Deposit review failed: '.$e->getMessage());
            return $this->failServerError('Could not review deposit request.');
        }
    }

    public function reviewWithdrawal($id)
    {
        $admin=$this->permissionActor('wallet_approvals');
        if(!$admin) return $this->failForbidden('Administrator access required.');
        if(getenv('ARENA_LIVE_MONEY_ENABLED')!=='true') return $this->fail('Withdrawal processing is disabled until legal and merchant approval.',403);
        $data=$this->request->getJSON(true)??[];
        $approve=($data['status']??'')==='approved';
        if(!$approve && ($data['status']??'')!=='rejected') return $this->failValidationErrors('Status must be approved or rejected.');
        $db=db_connect(); $db->transBegin();
        try {
            $request=$db->query('SELECT * FROM withdrawal_requests WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$request) { $db->transRollback(); return $this->failNotFound('Withdrawal request not found.'); }
            if($request['status']!=='pending') { $db->transRollback(); return $this->fail('Withdrawal request has already been reviewed.',409); }
            $code=null;
            if($approve) {
                // Manual redemption only. No API or automated payout is triggered.
                $code=strtoupper(bin2hex(random_bytes(6)));
                $db->table('withdrawal_requests')->where('id',(int)$id)->update(['status'=>'approved','redeem_code'=>$code,'reviewed_by'=>$admin,'reviewed_at'=>date('Y-m-d H:i:s')]);
            } else {
                $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$request['user_id']])->getRowArray();
                if(!$wallet) throw new \RuntimeException('Wallet account not found');
                $amount=(int)$request['amount_paise'];
                $newWinnings=(int)$wallet['winnings_paise']+$amount;
                $total=(int)$wallet['deposit_paise']+$newWinnings+(int)$wallet['bonus_paise'];
                $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['winnings_paise'=>$newWinnings]);
                $db->table('wallet_ledger')->insert([
                    'wallet_account_id'=>$wallet['id'],'user_id'=>$request['user_id'],'entry_type'=>'admin_adjustment',
                    'amount_paise'=>$amount,'balance_after_paise'=>$total,'deposit_delta_paise'=>0,
                    'winnings_delta_paise'=>$amount,'bonus_delta_paise'=>0,'reference_type'=>'withdrawal_request',
                    'reference_id'=>(int)$id,'idempotency_key'=>'wr-reject:'.(int)$id,'description'=>'Rejected withdrawal returned to winnings',
                ]);
                $db->table('withdrawal_requests')->where('id',(int)$id)->update(['status'=>'rejected','reviewed_by'=>$admin,'reviewed_at'=>date('Y-m-d H:i:s')]);
            }
            $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>$approve?'wallet.withdrawal.approve_manual':'wallet.withdrawal.reject_refund','entity_type'=>'withdrawal_request','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Withdrawal review transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>$approve?'approved':'rejected','redeem_code'=>$code,'payout_execution'=>'manual_only']);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Withdrawal review failed: '.$e->getMessage());
            return $this->failServerError('Could not review withdrawal request.');
        }
    }

    public function paymentSettings()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $rows=db_connect()->table('payment_gateway_settings')->select('id,provider,gateway_name,mode,is_active,is_primary,supports_deposits,supports_payouts,upi_id,qr_image_url,usage_count,last_used_at')->orderBy('id','DESC')->get()->getResultArray();
        return $this->respond(['settings'=>$rows,'live_money_enabled'=>getenv('ARENA_LIVE_MONEY_ENABLED')==='true']);
    }

    public function savePaymentSetting()
    {
        $admin=$this->adminId();
        if(!$admin) return $this->failForbidden('Administrator access required.');
        $data=$this->request->getJSON(true)??[];
        $provider=strtolower(trim((string)($data['provider']??'')));
        $name=trim((string)($data['gateway_name']??''));
        $mode=($data['mode']??'test')==='live'?'live':'test';
        $upi=trim((string)($data['upi_id']??''));
        $qr=trim((string)($data['qr_image_url']??''));
        if(!in_array($provider,['zapupi','manual_upi','razorpay','custom'],true) || $name==='') return $this->failValidationErrors('Provide a supported payment provider and display name.');
        if($upi!=='' && !preg_match('/^[\w.\-]{2,256}@[\w]{2,64}$/',$upi)) return $this->failValidationErrors('Enter a valid UPI ID.');
        if($qr!=='' && (!filter_var($qr,FILTER_VALIDATE_URL) || !str_starts_with($qr,'https://'))) return $this->failValidationErrors('QR image URL must be HTTPS.');
        $active=(getenv('ARENA_LIVE_MONEY_ENABLED')==='true') && !empty($data['is_active']);
        $row=['provider'=>$provider,'gateway_name'=>$name,'mode'=>$mode,'is_active'=>$active?1:0,'is_primary'=>$active && !empty($data['is_primary'])?1:0,'supports_deposits'=>1,'supports_payouts'=>0,'upi_id'=>$upi?:null,'qr_image_url'=>$qr?:null,'updated_at'=>date('Y-m-d H:i:s')];
        if(!empty($data['api_key'])) {
            $key=getenv('ARENA_CREDENTIAL_ENCRYPTION_KEY');
            if(!$key) return $this->fail('Set ARENA_CREDENTIAL_ENCRYPTION_KEY in the server environment before saving provider credentials.',503);
            $iv=random_bytes(12); $tag='';
            $cipher=openssl_encrypt((string)$data['api_key'],'aes-256-gcm',hash('sha256',$key,true),OPENSSL_RAW_DATA,$iv,$tag);
            if($cipher===false) return $this->failServerError('Could not encrypt provider credentials.');
            $row['api_key_encrypted']=base64_encode($iv.$tag.$cipher);
        }
        $db=db_connect();
        if(!empty($data['id'])) $db->table('payment_gateway_settings')->where('id',(int)$data['id'])->update($row);
        else { $row['created_at']=date('Y-m-d H:i:s'); $db->table('payment_gateway_settings')->insert($row); }
        $id=(int)($data['id']??$db->insertID());
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'payment.gateway.save','entity_type'=>'payment_gateway_setting','entity_id'=>$id]);
        return $this->respond(['success'=>true,'id'=>$id,'is_active'=>$active,'live_money_enabled'=>getenv('ARENA_LIVE_MONEY_ENABLED')==='true']);
    }
}
