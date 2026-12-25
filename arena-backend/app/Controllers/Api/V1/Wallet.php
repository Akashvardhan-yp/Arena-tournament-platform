<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class Wallet extends ResourceController
{
    protected $format='json';

    private function requireLiveMoney()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true') return $this->fail('Verify your email before using wallet money features.',403);
        if (!\App\Libraries\MoneyFeaturePolicy::isEnabled()) {
            return $this->fail('Deposits and withdrawals are disabled until legal eligibility and merchant approval are confirmed.', 403);
        }
        return null;
    }

    public function findTransferRecipient()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $username=trim((string)($this->request->getGet('username')??''));
        if(strlen($username)<3 || strlen($username)>40) return $this->failValidationErrors('Enter a valid player username.');
        $rows=db_connect()->query(
            "SELECT p.id,p.user_id,p.username,p.avatar_url FROM player_profiles p
             JOIN users u ON u.id=p.user_id
             WHERE u.status='active' AND p.user_id<>? AND LOWER(p.username)=?
             ORDER BY p.username ASC LIMIT 2",
            [$uid,strtolower($username)]
        )->getResultArray();
        return $this->respond(['players'=>$rows]);
    }

    /**
     * Complete transfers after their five-hour sender cancellation window.
     * The transfer row is locked first; the recipient credit and ledger entry
     * are committed with the status change in one MySQL transaction.
     */
    private function completeDueTransferRows(): int
    {
        // A pending transfer must never settle automatically while game-linked
        // wallet movement is disabled for this market.
        if (!\\App\\Libraries\\MoneyFeaturePolicy::isEnabled()) {
            return 0;
        }

        $db = db_connect();
        $db->transBegin();
        try {
            $due = $db->query(
                "SELECT * FROM wallet_transfers
                 WHERE status='pending' AND cancellable_until IS NOT NULL AND cancellable_until <= NOW()
                 ORDER BY id ASC LIMIT 100 FOR UPDATE"
            )->getResultArray();
            $completed = 0;
            foreach ($due as $transfer) {
                $transferId = (int)$transfer['id'];
                $receiver = $db->query(
                    'SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',
                    [(int)$transfer['recipient_user_id']]
                )->getRowArray();
                if (!$receiver) {
                    throw new \RuntimeException('Recipient wallet not found for due transfer '.$transferId);
                }

                $deposit = (int)$transfer['deposit_amount_paise'];
                $winnings = (int)$transfer['winnings_amount_paise'];
                $newDeposit = (int)$receiver['deposit_paise'] + $deposit;
                $newWinnings = (int)$receiver['winnings_paise'] + $winnings;
                $balance = $newDeposit + $newWinnings + (int)$receiver['bonus_paise'];

                $db->table('wallet_accounts')->where('id', $receiver['id'])->update([
                    'deposit_paise' => $newDeposit,
                    'winnings_paise' => $newWinnings,
                ]);
                $db->table('wallet_ledger')->insert([
                    'wallet_account_id' => $receiver['id'],
                    'user_id' => (int)$transfer['recipient_user_id'],
                    'entry_type' => 'transfer_in',
                    'amount_paise' => (int)$transfer['amount_paise'],
                    'balance_after_paise' => $balance,
                    'deposit_delta_paise' => $deposit,
                    'winnings_delta_paise' => $winnings,
                    'bonus_delta_paise' => 0,
                    'reference_type' => 'wallet_transfer',
                    'reference_id' => $transferId,
                    'idempotency_key' => 'transfer-in:'.$transferId,
                    'description' => 'Player wallet transfer received',
                ]);
                $db->table('wallet_transfers')->where('id', $transferId)->where('status', 'pending')->update([
                    'status' => 'completed',
                    'completed_at' => date('Y-m-d H:i:s'),
                ]);

                foreach ([(int)$transfer['sender_user_id'] => 'Transfer completed', (int)$transfer['recipient_user_id'] => 'Transfer received'] as $userId => $title) {
                    $profile = $db->table('player_profiles')->select('id')->where('user_id', $userId)->get()->getRowArray();
                    if ($profile) {
                        $db->table('notifications')->insert([
                            'player_id' => (int)$profile['id'],
                            'title' => $title,
                            'message' => 'A wallet transfer of '.number_format((int)$transfer['amount_paise'] / 100, 2).' INR has completed.',
                            'type' => 'success',
                        ]);
                    }
                }
                $completed++;
            }
            if ($db->transStatus() === false) throw new \RuntimeException('Transfer completion transaction failed');
            $db->transCommit();
            return $completed;
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Due wallet transfer completion failed: '.$e->getMessage());
            throw $e;
        }
    }

    public function transfers()
    {
        $this->completeDueTransferRows();
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db = db_connect();
        $rows = $db->table('wallet_transfers t')
            ->select('t.*,su.email AS sender_email,ru.email AS recipient_email,sp.username AS sender_username,rp.username AS recipient_username')
            ->join('users su', 'su.id=t.sender_user_id')
            ->join('users ru', 'ru.id=t.recipient_user_id')
            ->join('player_profiles sp', 'sp.user_id=su.id', 'left')
            ->join('player_profiles rp', 'rp.user_id=ru.id', 'left')
            ->groupStart()->where('t.sender_user_id', $uid)->orWhere('t.recipient_user_id', $uid)->groupEnd()
            ->orderBy('t.id', 'DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['transfers' => $rows]);
    }

    public function completeDueTransfers()
    {
        try {
            $count = $this->completeDueTransferRows();
            return $this->respond(['success' => true, 'completed_count' => $count]);
        } catch (\Throwable $e) {
            return $this->failServerError('Could not complete due wallet transfers.');
        }
    }

    public function createTransfer()
    {
        if ($blocked = $this->requireLiveMoney()) return $blocked;
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $d = $this->request->getJSON(true) ?? [];
        $amount = (int)($d['amount_paise'] ?? 0);
        $recipientEmail = strtolower(trim((string)($d['recipient_email'] ?? '')));
        $recipientUsername = strtolower(trim((string)($d['recipient_username'] ?? '')));
        $recipientPlayerId = (int)($d['recipient_player_id'] ?? 0);
        $referralCode = strtoupper(trim((string)($d['referral_code'] ?? '')));
        $key = trim($this->request->getHeaderLine('Idempotency-Key'));
        if ($amount < 1000 || strlen($key) < 8 || strlen($key) > 100 ||
            ($recipientEmail === '' && $recipientUsername === '' && $recipientPlayerId < 1 && $referralCode === '')) {
            return $this->failValidationErrors('Enter a recipient, a transfer amount of at least ₹10, and an Idempotency-Key.');
        }

        $db = db_connect();
        $old = $db->table('wallet_transfers')->where('sender_user_id', $uid)->where('idempotency_key', $key)->get()->getRowArray();
        if ($old) return $this->respond(['success' => true, 'transfer' => $old, 'already_processed' => true]);

        if ($recipientPlayerId > 0) {
            $recipient = $recipientUsername !== ''
                ? $db->query(
                    "SELECT u.* FROM player_profiles p JOIN users u ON u.id=p.user_id
                     WHERE p.id=? AND LOWER(p.username)=? AND u.status='active' LIMIT 1",
                    [$recipientPlayerId, $recipientUsername]
                )->getRowArray()
                : $db->query(
                    "SELECT u.* FROM player_profiles p JOIN users u ON u.id=p.user_id
                     WHERE p.id=? AND u.status='active' LIMIT 1",
                    [$recipientPlayerId]
                )->getRowArray();
        } elseif ($recipientUsername !== '') {
            $recipient = $db->query(
                "SELECT u.* FROM player_profiles p JOIN users u ON u.id=p.user_id
                 WHERE LOWER(p.username)=? AND u.status='active' LIMIT 1",
                [$recipientUsername]
            )->getRowArray();
        } elseif ($recipientEmail !== '') {
            $recipient = $db->table('users')->where('email', $recipientEmail)->where('status', 'active')->get()->getRowArray();
        } else {
            $recipient = $db->table('player_profiles p')->select('u.*')->join('users u', 'u.id=p.user_id')
                ->where('p.referral_code', $referralCode)->where('u.status', 'active')->get()->getRowArray();
        }
        if (!$recipient) return $this->failNotFound('Recipient account not found.');
        $to = (int)$recipient['id'];
        if ($to === $uid) return $this->failValidationErrors('You cannot transfer money to yourself.');

        $economy = $db->query('SELECT transfer_fee_basis_points FROM economy_settings WHERE id=1')->getRowArray();
        $fee = (int)floor($amount * (int)($economy['transfer_fee_basis_points'] ?? 0) / 10000);
        $totalDebit = $amount + $fee;

        $db->transBegin();
        try {
            $wallets = $db->query(
                'SELECT * FROM wallet_accounts WHERE user_id IN (?,?) ORDER BY user_id FOR UPDATE',
                [$uid, $to]
            )->getResultArray();
            $byUser = [];
            foreach ($wallets as $wallet) $byUser[(int)$wallet['user_id']] = $wallet;
            $sender = $byUser[$uid] ?? null;
            $receiver = $byUser[$to] ?? null;
            if (!$sender || !$receiver || $sender['status'] !== 'active' || $receiver['status'] !== 'active') {
                $db->transRollback();
                return $this->fail('A wallet is unavailable for this transfer.', 409);
            }
            $spendable = (int)$sender['deposit_paise'] + (int)$sender['winnings_paise'];
            if ($spendable < $totalDebit) {
                $db->transRollback();
                return $this->fail('Insufficient spendable balance for amount and transfer fee.', 409);
            }

            $transferDeposit = min((int)$sender['deposit_paise'], $amount);
            $transferWinnings = $amount - $transferDeposit;
            $remainingDeposit = (int)$sender['deposit_paise'] - $transferDeposit;
            $remainingWinnings = (int)$sender['winnings_paise'] - $transferWinnings;
            $feeDeposit = min($remainingDeposit, $fee);
            $feeWinnings = $fee - $feeDeposit;
            $newSenderDeposit = $remainingDeposit - $feeDeposit;
            $newSenderWinnings = $remainingWinnings - $feeWinnings;
            $senderTotal = $newSenderDeposit + $newSenderWinnings + (int)$sender['bonus_paise'];

            $db->table('wallet_accounts')->where('id', $sender['id'])->update([
                'deposit_paise' => $newSenderDeposit,
                'winnings_paise' => $newSenderWinnings,
            ]);
            $db->table('wallet_transfers')->insert([
                'sender_user_id' => $uid,
                'recipient_user_id' => $to,
                'amount_paise' => $amount,
                'fee_paise' => $fee,
                'deposit_amount_paise' => $transferDeposit,
                'winnings_amount_paise' => $transferWinnings,
                'fee_deposit_paise' => $feeDeposit,
                'fee_winnings_paise' => $feeWinnings,
                'status' => 'pending',
                'idempotency_key' => $key,
                'note' => substr(trim((string)($d['note'] ?? '')), 0, 255),
                'cancellable_until' => date('Y-m-d H:i:s', time() + 5 * 60 * 60),
            ]);
            $transferId = (int)$db->insertID();
            $db->table('wallet_ledger')->insert([
                'wallet_account_id' => $sender['id'], 'user_id' => $uid, 'entry_type' => 'transfer_out',
                'amount_paise' => -$totalDebit, 'balance_after_paise' => $senderTotal,
                'deposit_delta_paise' => -$transferDeposit - $feeDeposit,
                'winnings_delta_paise' => -$transferWinnings - $feeWinnings, 'bonus_delta_paise' => 0,
                'reference_type' => 'wallet_transfer', 'reference_id' => $transferId,
                'idempotency_key' => 'transfer-out:'.$transferId,
                'description' => 'Player wallet transfer pending for five-hour cancellation window',
            ]);
            foreach ([$uid => 'Transfer sent', $to => 'Transfer incoming'] as $userId => $title) {
                $profile = $db->table('player_profiles')->select('id')->where('user_id', $userId)->get()->getRowArray();
                if ($profile) {
                    $db->table('notifications')->insert([
                        'player_id' => (int)$profile['id'],
                        'title' => $title,
                        'message' => 'A wallet transfer of '.number_format($amount / 100, 2).' INR is pending for five hours. The sender may cancel it during this period.',
                        'type' => 'info',
                    ]);
                }
            }
            if ($db->transStatus() === false) throw new \RuntimeException('Wallet transfer transaction failed');
            $db->transCommit();
            return $this->respondCreated([
                'success' => true, 'transfer_id' => $transferId, 'amount_paise' => $amount, 'fee_paise' => $fee,
                'status' => 'pending', 'cancellable_until' => date('Y-m-d H:i:s', time() + 5 * 60 * 60),
            ]);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Wallet transfer request failed: '.$e->getMessage());
            return $this->failServerError('Could not submit wallet transfer.');
        }
    }

    public function cancelTransfer($id)
    {
        if ($blocked = $this->requireLiveMoney()) return $blocked;
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db = db_connect();
        $db->transBegin();
        try {
            $transfer = $db->query(
                'SELECT * FROM wallet_transfers WHERE id=? AND sender_user_id=? FOR UPDATE',
                [(int)$id, $uid]
            )->getRowArray();
            if (!$transfer || $transfer['status'] !== 'pending') {
                $db->transRollback();
                return $this->fail('Only your own pending transfers can be cancelled.', 409);
            }
            if (empty($transfer['cancellable_until']) || $transfer['cancellable_until'] <= date('Y-m-d H:i:s')) {
                $db->transRollback();
                try { $this->completeDueTransferRows(); } catch (\Throwable $ignored) {}
                return $this->fail('The five-hour transfer cancellation window has passed.', 409);
            }

            $wallet = $db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE', [$uid])->getRowArray();
            if (!$wallet) throw new \RuntimeException('Sender wallet not found.');
            $depositRestore = (int)$transfer['deposit_amount_paise'] + (int)$transfer['fee_deposit_paise'];
            $winningsRestore = (int)$transfer['winnings_amount_paise'] + (int)$transfer['fee_winnings_paise'];
            $newDeposit = (int)$wallet['deposit_paise'] + $depositRestore;
            $newWinnings = (int)$wallet['winnings_paise'] + $winningsRestore;
            $newBalance = $newDeposit + $newWinnings + (int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id', $wallet['id'])->update([
                'deposit_paise' => $newDeposit, 'winnings_paise' => $newWinnings,
            ]);
            $db->table('wallet_transfers')->where('id', (int)$id)->where('status', 'pending')->update([
                'status' => 'cancelled', 'cancelled_at' => date('Y-m-d H:i:s'),
            ]);
            $restoreTotal = $depositRestore + $winningsRestore;
            $db->table('wallet_ledger')->insert([
                'wallet_account_id' => $wallet['id'], 'user_id' => $uid, 'entry_type' => 'admin_adjustment',
                'amount_paise' => $restoreTotal, 'balance_after_paise' => $newBalance,
                'deposit_delta_paise' => $depositRestore, 'winnings_delta_paise' => $winningsRestore,
                'bonus_delta_paise' => 0, 'reference_type' => 'wallet_transfer', 'reference_id' => (int)$id,
                'idempotency_key' => 'transfer-cancel:'.(int)$id,
                'description' => 'Player cancelled pending transfer; amount and fee returned',
            ]);
            $recipientProfile = $db->table('player_profiles')->select('id')->where('user_id', (int)$transfer['recipient_user_id'])->get()->getRowArray();
            if ($recipientProfile) {
                $db->table('notifications')->insert([
                    'player_id' => (int)$recipientProfile['id'], 'title' => 'Transfer cancelled',
                    'message' => 'The sender cancelled the pending wallet transfer.',
                    'type' => 'warning',
                ]);
            }
            if ($db->transStatus() === false) throw new \RuntimeException('Wallet transfer cancellation failed');
            $db->transCommit();
            return $this->respond([
                'success' => true, 'status' => 'cancelled', 'returned_to_sender_paise' => $restoreTotal,
            ]);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Wallet transfer cancellation failed: '.$e->getMessage());
            return $this->failServerError('Could not cancel wallet transfer.');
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
        $eligible=\App\Libraries\MoneyFeaturePolicy::isEnabled() && $this->request->getHeaderLine('X-Arena-Email-Verified')==='true' && $wallet && $wallet['status']==='active' && (int)$wallet['winnings_paise']>=(int)$settings['min_withdrawal_paise'] && $remainingRequests>0 && $remainingAmount>0;
        return $this->respond(['tier_key'=>'normal','tier_name'=>'Normal','minimum_paise'=>(int)$settings['min_withdrawal_paise'],'daily_amount_cap_paise'=>(int)$settings['daily_withdrawal_amount_cap_paise'],'daily_request_cap'=>(int)$settings['daily_withdrawal_request_cap'],'daily_used_requests'=>(int)$used['request_count'],'daily_amount_used_paise'=>(int)$used['amount_used'],'daily_remaining_requests'=>$remainingRequests,'daily_remaining_amount_paise'=>$remainingAmount,'available_winnings_paise'=>(int)($wallet['winnings_paise']??0),'can_withdraw'=>(bool)$eligible,'live_money_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
    }

    public function summary()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $w=db_connect()->table('wallet_accounts')->where('user_id',$uid)->get()->getRowArray();
        if(!$w) return $this->failNotFound('Wallet not found.');
        return $this->respond(['balance_paise'=>(int)$w['balance_paise'],'deposit_paise'=>(int)$w['deposit_paise'],'winnings_paise'=>(int)$w['winnings_paise'],'bonus_paise'=>(int)$w['bonus_paise'],'currency'=>$w['currency'],'status'=>$w['status'],'live_money_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
    }

    public function transactions()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $rows=db_connect()->query("SELECT l.id AS id, w.id AS withdrawal_request_id, l.entry_type AS type, ABS(l.amount_paise) AS amount_paise, l.created_at, COALESCE(w.status,d.status,t.status,CASE WHEN l.entry_type='withdrawal' THEN 'pending' ELSE 'approved' END) AS status, w.payout_method,w.upi_id,w.email AS gmail,w.redeem_code,w.cancellable_until,d.method AS deposit_method,d.utr_number,d.payer_upi_id, CASE WHEN t.sender_user_id=? THEN rp.username ELSE sp.username END AS counterparty_username FROM wallet_ledger l LEFT JOIN withdrawal_requests w ON l.reference_type='withdrawal_request' AND l.reference_id=w.id LEFT JOIN deposit_requests d ON l.reference_type='deposit_request' AND l.reference_id=d.id LEFT JOIN wallet_transfers t ON l.reference_type='wallet_transfer' AND l.reference_id=t.id LEFT JOIN player_profiles sp ON sp.user_id=t.sender_user_id LEFT JOIN player_profiles rp ON rp.user_id=t.recipient_user_id WHERE l.user_id=? ORDER BY l.id DESC LIMIT 100",[$uid,$uid])->getResultArray();
        foreach($rows as &$row) { if(!empty($row['payer_upi_id'])) $row['upi_id']=$row['payer_upi_id']; unset($row['payer_upi_id']); }
        return $this->respond(['transactions'=>$rows]);
    }

    public function paymentMethods()
    {
        $db=db_connect();
        $moneyEnabled=\App\Libraries\MoneyFeaturePolicy::isEnabled();
        $rows=$moneyEnabled
            ? $db->table('payment_gateway_settings')->select('id,provider,gateway_name,mode,upi_id,qr_image_url,supports_deposits,is_primary')->where('is_active',1)->where('supports_deposits',1)->orderBy('is_primary','DESC')->get()->getResultArray()
            : [];
        $mode=$db->table('deposit_mode_settings')->where('mode_key','deposit')->get()->getRowArray();
        $upiMethods=$moneyEnabled
            ? $db->table('upi_payment_settings')->select('id,label,upi_id,qr_image_url,is_primary')->where('is_active',1)->orderBy('is_primary','DESC')->get()->getResultArray()
            : [];
        $depositMode=$moneyEnabled && $mode && !empty($mode['config'])
            ? json_decode($mode['config'],true)
            : ['mode'=>'disabled'];
        return $this->respond(['methods'=>$rows,'upi_methods'=>$upiMethods,'deposit_mode'=>$depositMode,'money_enabled'=>$moneyEnabled]);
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
        $payoutMethod=($data['payout_method']??'upi')==='redeem_code'?'redeem_code':'upi';
        $name=trim((string)($data['name']??''));
        $email=strtolower(trim((string)($data['email']??'')));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if(strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Idempotency-Key header (8-100 characters) is required.');
        $validPayoutDetails=$payoutMethod==='upi'?preg_match('/^[\\w.\\-]{2,256}@[\\w]{2,64}$/',$upi):filter_var($email,FILTER_VALIDATE_EMAIL);
        if($amount<1 || !$validPayoutDetails || strlen($name)<2 || strlen($name)>100 || !filter_var($email,FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Enter a valid amount, payout details, name and email.');
        $db=db_connect();
        $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old) {
            if($old['response_json']) return $this->respond(json_decode($old['response_json'],true));
            return $this->fail('This withdrawal request is already being processed. Retry with the same key.',409);
        }
        $economy=$db->query('SELECT min_withdrawal_paise,withdrawal_fee_basis_points,daily_withdrawal_amount_cap_paise,daily_withdrawal_request_cap,withdrawal_cancel_minutes FROM economy_settings WHERE id=1')->getRowArray();
        if($amount<(int)$economy['min_withdrawal_paise']) return $this->failValidationErrors('Withdrawal amount is below the configured minimum.');
        $profile=$db->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failForbidden('An active player profile is required.');
        $dailyAmountCap=(int)$economy['daily_withdrawal_amount_cap_paise'];
        $dailyRequestCap=(int)$economy['daily_withdrawal_request_cap'];
        $passLimits=$db->query("SELECT p.daily_withdrawal_cap_paise,p.daily_withdrawal_request_cap FROM arena_pass_subscriptions s JOIN arena_pass_plans p ON p.id=s.plan_id WHERE s.player_id=? AND s.status='active' AND s.current_period_end>NOW() ORDER BY s.id DESC LIMIT 1",[(int)$profile['id']])->getRowArray();
        if($passLimits) {
            if((int)$passLimits['daily_withdrawal_cap_paise']>0) $dailyAmountCap=$dailyAmountCap>0?min($dailyAmountCap,(int)$passLimits['daily_withdrawal_cap_paise']):(int)$passLimits['daily_withdrawal_cap_paise'];
            if((int)$passLimits['daily_withdrawal_request_cap']>0) $dailyRequestCap=$dailyRequestCap>0?min($dailyRequestCap,(int)$passLimits['daily_withdrawal_request_cap']):(int)$passLimits['daily_withdrawal_request_cap'];
        }
        $daily=$db->query("SELECT COUNT(*) AS request_count,COALESCE(SUM(amount_paise),0) AS total_paise FROM withdrawal_requests WHERE user_id=? AND created_at>=? AND status IN ('pending','approved')",[$uid,date('Y-m-d 00:00:00')])->getRowArray();
        if((int)$daily['request_count'] >= $dailyRequestCap || (int)$daily['total_paise']+$amount > $dailyAmountCap) return $this->fail('Daily withdrawal limit reached.',429);
        $db->transBegin();
        try {
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active' || (int)$wallet['winnings_paise']<$amount) { $db->transRollback(); return $this->fail('Only available winnings can be withdrawn.',409); }
            $replayed=$db->query('SELECT response_json FROM idempotency_keys WHERE user_id=? AND idempotency_key=? FOR UPDATE',[$uid,$key])->getRowArray();
            if($replayed) {
                $db->transRollback();
                if($replayed['response_json']) return $this->respond(json_decode($replayed['response_json'],true));
                return $this->fail('This withdrawal request is already being processed. Retry with the same key.',409);
            }
            $dailyLocked=$db->query("SELECT COUNT(*) AS request_count,COALESCE(SUM(amount_paise),0) AS total_paise FROM withdrawal_requests WHERE user_id=? AND created_at>=? AND status IN ('pending','approved')",[$uid,date('Y-m-d 00:00:00')])->getRowArray();
            if((int)$dailyLocked['request_count'] >= $dailyRequestCap || (int)$dailyLocked['total_paise']+$amount > $dailyAmountCap) { $db->transRollback(); return $this->fail('Daily withdrawal limit reached.',429); }
            $fee=(int)floor($amount*(int)$economy['withdrawal_fee_basis_points']/10000);
            $newWinnings=(int)$wallet['winnings_paise']-$amount;
            $newTotal=(int)$wallet['deposit_paise']+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['winnings_paise'=>$newWinnings]);
            $db->table('withdrawal_requests')->insert(['user_id'=>$uid,'amount_paise'=>$amount,'fee_paise'=>$fee,'net_amount_paise'=>$amount-$fee,'payout_method'=>$payoutMethod,'upi_id'=>$payoutMethod==='upi'?$upi:null,'player_name'=>$name,'email'=>$email,'status'=>'pending','cancellable_until'=>date('Y-m-d H:i:s',time()+(int)$economy['withdrawal_cancel_minutes']*60)]);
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
