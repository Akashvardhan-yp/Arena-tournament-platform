<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class Wallet extends ResourceController
{
    protected $format='json';

    private function requireLiveMoney()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true') return $this->fail('Verify your email before using wallet money features.',403);
        if (getenv('ARENA_LIVE_MONEY_ENABLED') !== 'true') {
            return $this->fail('Deposits and withdrawals are disabled until legal eligibility and merchant approval are confirmed.', 403);
        }
        return null;
    }

    public function findTransferRecipient()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $username=trim((string)($this->request->getGet('username')??''));
        if(strlen($username)<3 || strlen($username)>40) return $this->failValidationErrors('Enter a valid player username.');
        $rows=db_connect()->table('player_profiles p')
            ->select('p.id,p.user_id,p.username,p.avatar_url')
            ->join('users u','u.id=p.user_id')
            ->where('u.status','active')
            ->where('p.user_id !=',$uid)
            ->where('LOWER(p.username)',strtolower($username))
            ->limit(2)->get()->getResultArray();
        return $this->respond(['players'=>$rows]);
    }

    public function transfers()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $db=db_connect();
        $rows=$db->table('wallet_transfers t')->select('t.*,su.email AS sender_email,ru.email AS recipient_email,sp.username AS sender_username,rp.username AS recipient_username')
            ->join('users su','su.id=t.sender_user_id')->join('users ru','ru.id=t.recipient_user_id')
            ->join('player_profiles sp','sp.user_id=su.id','left')->join('player_profiles rp','rp.user_id=ru.id','left')
            ->groupStart()->where('t.sender_user_id',$uid)->orWhere('t.recipient_user_id',$uid)->groupEnd()
            ->orderBy('t.id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['transfers'=>$rows]);
    }

    public function createTransfer()
    {
        if($blocked=$this->requireLiveMoney()) return $blocked;
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $d=$this->request->getJSON(true)??[]; $amount=(int)($d['amount_paise']??0);
        $recipientEmail=strtolower(trim((string)($d['recipient_email']??'')));
        $referralCode=strtoupper(trim((string)($d['referral_code']??'')));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if($amount<1 || strlen($key)<8 || strlen($key)>100 || ($recipientEmail==='' && $referralCode==='')) return $this->failValidationErrors('Amount, recipient and Idempotency-Key are required.');
        $db=db_connect();
        $old=$db->table('wallet_transfers')->where('sender_user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old) return $this->respond(['success'=>true,'transfer'=>$old,'already_processed'=>true]);
        if($recipientEmail!=='') $recipient=$db->table('users')->where('email',$recipientEmail)->where('status','active')->get()->getRowArray();
        else $recipient=$db->table('player_profiles p')->select('u.*')->join('users u','u.id=p.user_id')->where('p.referral_code',$referralCode)->where('u.status','active')->get()->getRowArray();
        if(!$recipient) return $this->failNotFound('Recipient account not found.');
        $to=(int)$recipient['id'];
        if($to===$uid) return $this->failValidationErrors('You cannot transfer money to yourself.');
        $economy=$db->query('SELECT transfer_fee_basis_points FROM economy_settings WHERE id=1')->getRowArray();
        $fee=(int)floor($amount*(int)$economy['transfer_fee_basis_points']/10000);
        $totalDebit=$amount+$fee;
        $db->transBegin();
        try {
            $wallets=$db->query('SELECT * FROM wallet_accounts WHERE user_id IN (?,?) ORDER BY user_id FOR UPDATE',[$uid,$to])->getResultArray();
            $byUser=[]; foreach($wallets as $wallet) $byUser[(int)$wallet['user_id']]=$wallet;
            $sender=$byUser[$uid]??null; $receiver=$byUser[$to]??null;
            if(!$sender || !$receiver || $sender['status']!=='active' || $receiver['status']!=='active') { $db->transRollback(); return $this->fail('A wallet is unavailable for this transfer.',409); }
            $spendable=(int)$sender['deposit_paise']+(int)$sender['winnings_paise'];
            if($spendable<$totalDebit) { $db->transRollback(); return $this->fail('Insufficient spendable balance for amount and transfer fee.',409); }
            $transferDeposit=min((int)$sender['deposit_paise'],$amount);
            $transferWinnings=$amount-$transferDeposit;
            $remainingDeposit=(int)$sender['deposit_paise']-$transferDeposit;
            $remainingWinnings=(int)$sender['winnings_paise']-$transferWinnings;
            $feeDeposit=min($remainingDeposit,$fee); $feeWinnings=$fee-$feeDeposit;
            $newSenderDeposit=$remainingDeposit-$feeDeposit; $newSenderWinnings=$remainingWinnings-$feeWinnings;
            $senderTotal=$newSenderDeposit+$newSenderWinnings+(int)$sender['bonus_paise'];
            $newReceiverDeposit=(int)$receiver['deposit_paise']+$transferDeposit;
            $newReceiverWinnings=(int)$receiver['winnings_paise']+$transferWinnings;
            $receiverTotal=$newReceiverDeposit+$newReceiverWinnings+(int)$receiver['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$sender['id'])->update(['deposit_paise'=>$newSenderDeposit,'winnings_paise'=>$newSenderWinnings]);
            $db->table('wallet_accounts')->where('id',$receiver['id'])->update(['deposit_paise'=>$newReceiverDeposit,'winnings_paise'=>$newReceiverWinnings]);
            $db->table('wallet_transfers')->insert(['sender_user_id'=>$uid,'recipient_user_id'=>$to,'amount_paise'=>$amount,'fee_paise'=>$fee,'deposit_amount_paise'=>$transferDeposit,'winnings_amount_paise'=>$transferWinnings,'status'=>'completed','idempotency_key'=>$key,'note'=>substr(trim((string)($d['note']??'')),0,255)]);
            $transferId=(int)$db->insertID();
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$sender['id'],'user_id'=>$uid,'entry_type'=>'transfer_out','amount_paise'=>-$totalDebit,'balance_after_paise'=>$senderTotal,'deposit_delta_paise'=>-$transferDeposit-$feeDeposit,'winnings_delta_paise'=>-$transferWinnings-$feeWinnings,'bonus_delta_paise'=>0,'reference_type'=>'wallet_transfer','reference_id'=>$transferId,'idempotency_key'=>'transfer-out:'.$transferId,'description'=>'Player wallet transfer sent']);
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$receiver['id'],'user_id'=>$to,'entry_type'=>'transfer_in','amount_paise'=>$amount,'balance_after_paise'=>$receiverTotal,'deposit_delta_paise'=>$transferDeposit,'winnings_delta_paise'=>$transferWinnings,'bonus_delta_paise'=>0,'reference_type'=>'wallet_transfer','reference_id'=>$transferId,'idempotency_key'=>'transfer-in:'.$transferId,'description'=>'Player wallet transfer received']);
            if($db->transStatus()===false) throw new \RuntimeException('Wallet transfer transaction failed');
            $db->transCommit();
            return $this->respondCreated(['success'=>true,'transfer_id'=>$transferId,'amount_paise'=>$amount,'fee_paise'=>$fee,'status'=>'completed']);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Wallet transfer failed: '.$e->getMessage());
            return $this->failServerError('Could not complete wallet transfer.');
        }
    }

    public function withdrawalEligibility()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $db=db_connect();
        $wallet=$db->table('wallet_accounts')->where('user_id',$uid)->get()->getRowArray();
        $settings=$db->table('economy_settings')->where('id',1)->get()->getRowArray();
        $used=$db->query("SELECT COUNT(*) AS request_count,COALESCE(SUM(amount_paise),0) AS amount_used FROM withdrawal_requests WHERE user_id=? AND created_at>=? AND status IN ('pending','approved')",[$uid,date('Y-m-d 00:00:00')])->getRowArray();
        $remainingRequests=max(0,(int)$settings['daily_withdrawal_request_cap']-(int)$used['request_count']);
        $remainingAmount=max(0,(int)$settings['daily_withdrawal_amount_cap_paise']-(int)$used['amount_used']);
        $eligible=getenv('ARENA_LIVE_MONEY_ENABLED')==='true' && $this->request->getHeaderLine('X-Arena-Email-Verified')==='true' && $wallet && $wallet['status']==='active' && (int)$wallet['winnings_paise']>=(int)$settings['min_withdrawal_paise'] && $remainingRequests>0 && $remainingAmount>0;
        return $this->respond(['tier_key'=>'normal','tier_name'=>'Normal','minimum_paise'=>(int)$settings['min_withdrawal_paise'],'daily_amount_cap_paise'=>(int)$settings['daily_withdrawal_amount_cap_paise'],'daily_request_cap'=>(int)$settings['daily_withdrawal_request_cap'],'daily_used_requests'=>(int)$used['request_count'],'daily_amount_used_paise'=>(int)$used['amount_used'],'daily_remaining_requests'=>$remainingRequests,'daily_remaining_amount_paise'=>$remainingAmount,'available_winnings_paise'=>(int)($wallet['winnings_paise']??0),'can_withdraw'=>(bool)$eligible,'live_money_enabled'=>getenv('ARENA_LIVE_MONEY_ENABLED')==='true']);
    }

    public function summary()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $w=db_connect()->table('wallet_accounts')->where('user_id',$uid)->get()->getRowArray();
        if(!$w) return $this->failNotFound('Wallet not found.');
        return $this->respond(['balance_paise'=>(int)$w['balance_paise'],'deposit_paise'=>(int)$w['deposit_paise'],'winnings_paise'=>(int)$w['winnings_paise'],'bonus_paise'=>(int)$w['bonus_paise'],'currency'=>$w['currency'],'status'=>$w['status']]);
    }

    public function transactions()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $rows=db_connect()->table('wallet_ledger')->where('user_id',$uid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['transactions'=>$rows]);
    }

    public function paymentMethods()
    {
        $db=db_connect();
        $rows=$db->table('payment_gateway_settings')->select('id,provider,gateway_name,mode,upi_id,qr_image_url,supports_deposits,is_primary')->where('is_active',1)->where('supports_deposits',1)->orderBy('is_primary','DESC')->get()->getResultArray();
        $mode=$db->table('deposit_mode_settings')->where('mode_key','deposit')->get()->getRowArray();
        $upiMethods=$db->table('upi_payment_settings')->select('id,label,upi_id,qr_image_url,is_primary')->where('is_active',1)->orderBy('is_primary','DESC')->get()->getResultArray();
        return $this->respond(['methods'=>$rows,'upi_methods'=>$upiMethods,'deposit_mode'=>($mode && !empty($mode['config']))?json_decode($mode['config'],true):['mode'=>'disabled'],'money_enabled'=>getenv('ARENA_LIVE_MONEY_ENABLED')==='true']);
    }

    public function createDeposit()
    {
        if($blocked=$this->requireLiveMoney()) return $blocked;
        $mode=db_connect()->table('deposit_mode_settings')->where('mode_key','deposit')->get()->getRowArray();
        $config=$mode && !empty($mode['config'])?json_decode($mode['config'],true):[];
        if(!$mode || !(int)$mode['is_enabled'] || ($config['mode']??'')!=='manual_upi') return $this->fail('Manual UPI deposits are not enabled by the administrator.',403);
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $data=$this->request->getJSON(true)??[];
        $amount=(int)($data['amount_paise']??0);
        $utr=strtoupper(preg_replace('/[^A-Z0-9]/','',trim((string)($data['utr_number']??''))));
        $payer=trim((string)($data['payer_upi_id']??''));
        $proof=trim((string)($data['proof_url']??''));
        if($amount<1 || strlen($utr)<4 || strlen($utr)>64 || !preg_match('/^[\w.\-]{2,256}@[\w]{2,64}$/',$payer)) return $this->failValidationErrors('Enter a valid amount, UPI ID and UTR/reference number.');
        if($proof!=='' && !filter_var($proof,FILTER_VALIDATE_URL)) return $this->failValidationErrors('Proof URL must be a valid HTTPS URL.');
        if($proof!=='' && !str_starts_with($proof,'https://')) return $this->failValidationErrors('Proof URL must use HTTPS.');
        $db=db_connect();
        $economy=$db->query('SELECT min_deposit_paise,max_deposit_paise,deposit_fee_basis_points FROM economy_settings WHERE id=1')->getRowArray();
        if($amount<(int)$economy['min_deposit_paise'] || $amount>(int)$economy['max_deposit_paise']) return $this->failValidationErrors('Deposit amount is outside the configured limits.');
        if($db->table('deposit_requests')->where('utr_number',$utr)->countAllResults()>0) return $this->fail('This UTR has already been submitted.',409);
        $fee=(int)floor($amount*(int)$economy['deposit_fee_basis_points']/10000);
        $db->table('deposit_requests')->insert(['user_id'=>$uid,'amount_paise'=>$amount,'fee_paise'=>$fee,'net_amount_paise'=>$amount-$fee,'method'=>'manual_upi','status'=>'pending','payer_upi_id'=>$payer,'utr_number'=>$utr,'proof_url'=>$proof?:null]);
        return $this->respondCreated(['id'=>(int)$db->insertID(),'status'=>'pending','message'=>'Deposit request submitted. Wallet credit occurs only after admin verification.']);
    }

    public function deposits()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $rows=db_connect()->table('deposit_requests')->where('user_id',$uid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['deposits'=>$rows]);
    }

    public function createWithdrawal()
    {
        if($blocked=$this->requireLiveMoney()) return $blocked;
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $data=$this->request->getJSON(true)??[];
        $amount=(int)($data['amount_paise']??0);
        $upi=trim((string)($data['upi_id']??''));
        $name=trim((string)($data['name']??''));
        $email=strtolower(trim((string)($data['email']??'')));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if(strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Idempotency-Key header (8-100 characters) is required.');
        if($amount<1 || !preg_match('/^[\w.\-]{2,256}@[\w]{2,64}$/',$upi) || strlen($name)<2 || strlen($name)>100 || !filter_var($email,FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Enter a valid amount, UPI ID, name and email.');
        $db=db_connect();
        $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        $economy=$db->query('SELECT min_withdrawal_paise,withdrawal_fee_basis_points,daily_withdrawal_amount_cap_paise,daily_withdrawal_request_cap,withdrawal_cancel_minutes FROM economy_settings WHERE id=1')->getRowArray();
        if($amount<(int)$economy['min_withdrawal_paise']) return $this->failValidationErrors('Withdrawal amount is below the configured minimum.');
        $daily=$db->query("SELECT COUNT(*) AS request_count,COALESCE(SUM(amount_paise),0) AS total_paise FROM withdrawal_requests WHERE user_id=? AND created_at>=? AND status IN ('pending','approved')",[$uid,date('Y-m-d 00:00:00')])->getRowArray();
        if((int)$daily['request_count'] >= (int)$economy['daily_withdrawal_request_cap'] || (int)$daily['total_paise']+$amount > (int)$economy['daily_withdrawal_amount_cap_paise']) return $this->fail('Daily withdrawal limit reached.',429);
        $db->transBegin();
        try {
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active' || (int)$wallet['winnings_paise']<$amount) { $db->transRollback(); return $this->fail('Only available winnings can be withdrawn.',409); }
            $fee=(int)floor($amount*(int)$economy['withdrawal_fee_basis_points']/10000);
            $newWinnings=(int)$wallet['winnings_paise']-$amount;
            $newTotal=(int)$wallet['deposit_paise']+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['winnings_paise'=>$newWinnings]);
            $db->table('withdrawal_requests')->insert(['user_id'=>$uid,'amount_paise'=>$amount,'fee_paise'=>$fee,'net_amount_paise'=>$amount-$fee,'payout_method'=>'upi','upi_id'=>$upi,'player_name'=>$name,'email'=>$email,'status'=>'pending','cancellable_until'=>date('Y-m-d H:i:s',time()+(int)$economy['withdrawal_cancel_minutes']*60)]);
            $requestId=(int)$db->insertID();
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'withdrawal','amount_paise'=>-$amount,'balance_after_paise'=>$newTotal,'deposit_delta_paise'=>0,'winnings_delta_paise'=>-$amount,'bonus_delta_paise'=>0,'reference_type'=>'withdrawal_request','reference_id'=>$requestId,'idempotency_key'=>'wr:'.hash('sha256',$key),'description'=>'Manual withdrawal request reserved from winnings']);
            $payload=['id'=>$requestId,'status'=>'pending','message'=>'Withdrawal request submitted for manual admin processing.'];
            $db->table('idempotency_keys')->insert(['user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'withdrawal_request','response_json'=>json_encode($payload)]);
            if($db->transStatus()===false) throw new \RuntimeException('Withdrawal transaction failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Withdrawal request failed: '.$e->getMessage());
            return $this->failServerError('Could not submit withdrawal request.');
        }
    }

    public function cancelWithdrawal($id)
    {
        if($blocked=$this->requireLiveMoney()) return $blocked;
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db=db_connect(); $db->transBegin();
        try {
            $request=$db->query('SELECT * FROM withdrawal_requests WHERE id=? AND user_id=? FOR UPDATE',[(int)$id,$uid])->getRowArray();
            if(!$request || $request['status']!=='pending') { $db->transRollback(); return $this->fail('Withdrawal cannot be cancelled.',409); }
            if($request['cancellable_until'] && $request['cancellable_until']<date('Y-m-d H:i:s')) { $db->transRollback(); return $this->fail('Withdrawal cancellation window has passed.',409); }
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet) throw new \RuntimeException('Wallet account not found');
            $amount=(int)$request['amount_paise']; $newWinnings=(int)$wallet['winnings_paise']+$amount;
            $total=(int)$wallet['deposit_paise']+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['winnings_paise'=>$newWinnings]);
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'admin_adjustment','amount_paise'=>$amount,'balance_after_paise'=>$total,'deposit_delta_paise'=>0,'winnings_delta_paise'=>$amount,'bonus_delta_paise'=>0,'reference_type'=>'withdrawal_request','reference_id'=>(int)$id,'idempotency_key'=>'wrc:'.(int)$id,'description'=>'Player cancelled pending manual withdrawal']);
            $db->table('withdrawal_requests')->where('id',(int)$id)->update(['status'=>'cancelled']);
            if($db->transStatus()===false) throw new \RuntimeException('Withdrawal cancellation transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>'cancelled','returned_to_winnings_paise'=>$amount]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Withdrawal cancellation failed: '.$e->getMessage());
            return $this->failServerError('Could not cancel withdrawal request.');
        }
    }

    public function withdrawals()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $rows=db_connect()->table('withdrawal_requests')->where('user_id',$uid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['withdrawals'=>$rows]);
    }
}
