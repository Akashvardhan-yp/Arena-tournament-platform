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
        $data=$this->request->getJSON(true)??[];
        $approve=($data['status']??'')==='approved';
        if(!$approve && ($data['status']??'')!=='rejected') return $this->failValidationErrors('Status must be approved or rejected.');

        $db=db_connect(); $db->transBegin();
        try {
            $deposit=$db->query('SELECT * FROM deposit_requests WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$deposit) { $db->transRollback(); return $this->failNotFound('Deposit request not found.'); }
            if($deposit['status']!=='pending') { $db->transRollback(); return $this->fail('Deposit request has already been reviewed.',409); }

            // Gateway deposits are never manually settled. Check this invariant
            // before the market feature gate, so the same provider-safety response
            // is enforced and tested even when the India market has money features off.
            if(($deposit['method']??'')==='gateway' || !empty($deposit['gateway_provider'])) {
                $db->transRollback();
                return $this->fail('Gateway deposits can only be settled after provider verification.',409);
            }
            if(!\\App\\Libraries\\MoneyFeaturePolicy::isEnabled()) {
                $db->transRollback();
                return $this->fail('Deposit settlement is disabled until legal and merchant approval.',403);
            }

            if($approve) {
                $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$deposit['user_id']])->getRowArray();
                if(!$wallet) throw new \\RuntimeException('Wallet account not found');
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
            if($db->transStatus()===false) throw new \\RuntimeException('Deposit review transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>$approve?'approved':'rejected','credited_paise'=>$approve?(int)$deposit['net_amount_paise']:0]);
        } catch(\\Throwable $e) {
            $db->transRollback(); log_message('error','Deposit review failed: '.$e->getMessage());
            return $this->failServerError('Could not review deposit request.');
        }
    }

    public function reviewWithdrawal($id)
    {
        $admin=$this->permissionActor('wallet_approvals');
        if(!$admin) return $this->failForbidden('Administrator access required.');
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Withdrawal processing is disabled until legal and merchant approval.',403);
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
                $code=strtoupper(trim((string)($data['redeem_code']??'')));
                if(($request['payout_method']??'upi')==='redeem_code') {
                    if(!preg_match('/^[A-Z0-9]{6,32}$/',$code)) { $db->transRollback(); return $this->failValidationErrors('Enter a valid 6-32 character redeem code.'); }
                    if($db->table('withdrawal_requests')->where('redeem_code',$code)->countAllResults()>0) { $db->transRollback(); return $this->fail('This redeem code has already been used.',409); }
                } else { $code=null; }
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
        return $this->respond(['settings'=>$rows,'live_money_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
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
        $active=(\App\Libraries\MoneyFeaturePolicy::isEnabled()) && !empty($data['is_active']);
        $row=['provider'=>$provider,'gateway_name'=>$name,'mode'=>$mode,'is_active'=>$active?1:0,'is_primary'=>$active && !empty($data['is_primary'])?1:0,'supports_deposits'=>1,'supports_payouts'=>0,'upi_id'=>$upi?:null,'qr_image_url'=>$qr?:null,'updated_at'=>date('Y-m-d H:i:s')];
        if(!empty($data['api_key']) || !empty($data['api_secret'])) {
            $key=getenv('ARENA_CREDENTIAL_ENCRYPTION_KEY');
            if(!$key) return $this->fail('Set ARENA_CREDENTIAL_ENCRYPTION_KEY in the server environment before saving provider credentials.',503);
            if(!empty($data['api_key'])) {
                $iv=random_bytes(12); $tag=''; $cipher=openssl_encrypt((string)$data['api_key'],'aes-256-gcm',hash('sha256',$key,true),OPENSSL_RAW_DATA,$iv,$tag);
                if($cipher===false) return $this->failServerError('Could not encrypt provider API key.');
                $row['api_key_encrypted']=base64_encode($iv.$tag.$cipher);
            }
            if(!empty($data['api_secret'])) {
                $iv=random_bytes(12); $tag=''; $cipher=openssl_encrypt((string)$data['api_secret'],'aes-256-gcm',hash('sha256',$key,true),OPENSSL_RAW_DATA,$iv,$tag);
                if($cipher===false) return $this->failServerError('Could not encrypt provider API secret.');
                $row['api_secret_encrypted']=base64_encode($iv.$tag.$cipher);
            }
        }
        $db=db_connect();
        if(!empty($data['id'])) $db->table('payment_gateway_settings')->where('id',(int)$data['id'])->update($row);
        else { $row['created_at']=date('Y-m-d H:i:s'); $db->table('payment_gateway_settings')->insert($row); }
        $id=(int)($data['id']??$db->insertID());
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'payment.gateway.save','entity_type'=>'payment_gateway_setting','entity_id'=>$id]);
        return $this->respond(['success'=>true,'id'=>$id,'is_active'=>$active,'live_money_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
    }
    public function deposits()
    {
        if(!$this->approverId()) return $this->failForbidden('Wallet approvals permission required.');
        $d=$this->request->getGet(); $db=db_connect();
        $builder=$db->table('deposit_requests d')->select('d.*,u.email,p.username')->join('users u','u.id=d.user_id')->join('player_profiles p','p.user_id=u.id','left');
        if(!empty($d['status'])) $builder->where('d.status',$d['status']);
        $rows=$builder->orderBy('d.id','DESC')->limit(300)->get()->getResultArray();
        return $this->respond(['deposits'=>$rows]);
    }

    public function withdrawals()
    {
        if(!$this->approverId()) return $this->failForbidden('Wallet approvals permission required.');
        $d=$this->request->getGet(); $builder=db_connect()->table('withdrawal_requests w')->select('w.*,u.email,p.username')->join('users u','u.id=w.user_id')->join('player_profiles p','p.user_id=u.id','left');
        if(!empty($d['status'])) $builder->where('w.status',$d['status']);
        return $this->respond(['withdrawals'=>$builder->orderBy('w.id','DESC')->limit(300)->get()->getResultArray()]);
    }

    public function requests()
    {
        if(!$this->approverId()) return $this->failForbidden('Wallet approvals permission required.');
        $d=$this->request->getGet(); $db=db_connect();
        $deposits=$db->table('deposit_requests d')->select("d.id,d.user_id,ROUND(d.amount_paise/100,2) AS amount,d.status,d.method AS deposit_method,'deposit' AS type,d.created_at,u.email AS user_email,p.username,d.utr_number,d.payer_upi_id AS upi_id")->join('users u','u.id=d.user_id')->join('player_profiles p','p.user_id=u.id','left')->orderBy('d.id','DESC')->limit(300)->get()->getResultArray();
        $withdrawals=$db->table('withdrawal_requests w')->select("w.id,w.user_id,ROUND(w.amount_paise/100,2) AS amount,w.status,'withdrawal' AS type,w.created_at,u.email AS user_email,p.username,w.payout_method,w.upi_id,w.email AS gmail,w.redeem_code,w.cancellable_until")->join('users u','u.id=w.user_id')->join('player_profiles p','p.user_id=u.id','left')->orderBy('w.id','DESC')->limit(300)->get()->getResultArray();
        $rows=array_merge($deposits,$withdrawals);
        if(!empty($d['status'])) $rows=array_values(array_filter($rows,fn($row)=>$row['status']===$d['status']));
        usort($rows,fn($a,$b)=>strcmp((string)$b['created_at'],(string)$a['created_at']));
        return $this->respond(['requests'=>array_slice($rows,0,500)]);
    }

    public function upiSettings()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $rows=db_connect()->table('upi_payment_settings')->orderBy('is_primary','DESC')->orderBy('id','DESC')->get()->getResultArray();
        return $this->respond(['settings'=>$rows]);
    }

    public function saveUpiSetting($id=null)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $upi=trim((string)($d['upi_id']??'')); $label=trim((string)($d['label']??''));
        if(!preg_match('/^[\w.\-]{2,256}@[\w]{2,64}$/',$upi)) return $this->failValidationErrors('Enter a valid UPI ID.');
        $qr=trim((string)($d['qr_image_url']??''));
        if($qr!=='' && (!filter_var($qr,FILTER_VALIDATE_URL) || !str_starts_with($qr,'https://'))) return $this->failValidationErrors('QR image URL must use HTTPS.');
        $row=['upi_id'=>$upi,'label'=>substr($label,0,120),'qr_image_url'=>$qr?:null,'is_active'=>(!empty($d['is_active']) && \App\Libraries\MoneyFeaturePolicy::isEnabled())?1:0,'is_primary'=>(!empty($d['is_primary']) && !empty($d['is_active']) && \App\Libraries\MoneyFeaturePolicy::isEnabled())?1:0];
        $db=db_connect(); $db->transBegin();
        if(!empty($row['is_primary'])) $db->table('upi_payment_settings')->update(['is_primary'=>0]);
        if($id) $db->table('upi_payment_settings')->where('id',(int)$id)->update($row);
        else { $db->table('upi_payment_settings')->insert($row); $id=(int)$db->insertID(); }
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not save UPI setting.'); }
        $db->transCommit();
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'payment.upi.save','entity_type'=>'upi_setting','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function deleteUpiSetting($id)
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        db_connect()->table('upi_payment_settings')->where('id',(int)$id)->delete();
        return $this->respond(['success'=>true]);
    }

    public function depositMode()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $row=db_connect()->table('deposit_mode_settings')->where('mode_key','deposit')->get()->getRowArray();
        return $this->respond(['setting'=>$row??['mode_key'=>'deposit','is_enabled'=>0,'config'=>null]]);
    }

    public function updateDepositMode()
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $mode=(string)($d['deposit_mode']??'disabled');
        if(!in_array($mode,['disabled','manual_upi','zapupi'],true)) return $this->failValidationErrors('Unsupported deposit mode.');
        $enabled=$mode!=='disabled' && \App\Libraries\MoneyFeaturePolicy::isEnabled();
        $db=db_connect();
        $db->query('INSERT INTO deposit_mode_settings (mode_key,is_enabled,config) VALUES (?,?,?) ON DUPLICATE KEY UPDATE is_enabled=VALUES(is_enabled),config=VALUES(config)', ['deposit',$enabled?1:0,json_encode(['mode'=>$mode])]);
        return $this->respond(['success'=>true,'mode'=>$mode,'is_enabled'=>$enabled]);
    }

    public function gatewayRotation()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        return $this->respond(['settings'=>db_connect()->table('payment_gateway_rotation_settings')->orderBy('priority')->get()->getResultArray()]);
    }

    public function updateGatewayRotation()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $id=(int)($d['gateway_id']??0);
        if(!$id) return $this->failValidationErrors('Gateway ID is required.');
        $db=db_connect();
        $db->query('INSERT INTO payment_gateway_rotation_settings (gateway_id,priority,weight,is_enabled) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE priority=VALUES(priority),weight=VALUES(weight),is_enabled=VALUES(is_enabled)',[$id,(int)($d['priority']??0),max(1,(int)($d['weight']??1)),empty($d['is_enabled'])?0:1]);
        return $this->respond(['success'=>true]);
    }

    public function payoutGatewayRotation()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        return $this->respond(['settings'=>db_connect()->table('payout_gateway_rotation_settings')->orderBy('priority')->get()->getResultArray()]);
    }

    public function updatePayoutGatewayRotation()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $id=(int)($d['gateway_id']??0);
        if(!$id) return $this->failValidationErrors('Gateway ID is required.');
        $db=db_connect();
        $db->query('INSERT INTO payout_gateway_rotation_settings (gateway_id,priority,is_enabled) VALUES (?,?,?) ON DUPLICATE KEY UPDATE priority=VALUES(priority),is_enabled=VALUES(is_enabled)',[$id,(int)($d['priority']??0),empty($d['is_enabled'])?0:1]);
        return $this->respond(['success'=>true]);
    }

    public function setGatewayActive($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $active=!empty($d['is_active']) && \App\Libraries\MoneyFeaturePolicy::isEnabled();
        db_connect()->table('payment_gateway_settings')->where('id',(int)$id)->update(['is_active'=>$active?1:0]);
        return $this->respond(['success'=>true,'is_active'=>$active]);
    }

    public function setGatewayPrimary($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Live payment provider selection is locked until approval.',403);
        $db=db_connect(); $db->transBegin();
        $gateway=$db->table('payment_gateway_settings')->where('id',(int)$id)->where('is_active',1)->get()->getRowArray();
        if(!$gateway) { $db->transRollback(); return $this->failNotFound('Active gateway not found.'); }
        $db->table('payment_gateway_settings')->update(['is_primary'=>0]);
        $db->table('payment_gateway_settings')->where('id',(int)$id)->update(['is_primary'=>1]);
        $db->transCommit();
        return $this->respond(['success'=>true]);
    }

    public function deletePaymentSetting($id=null)
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $db=db_connect();
        $row=$db->table('payment_gateway_settings')->where('id',(int)$id)->get()->getRowArray();
        if(!$row) return $this->failNotFound('Payment gateway setting not found.');
        $db->table('payment_gateway_settings')->where('id',(int)$id)->update(['is_active'=>0,'is_primary'=>0,'is_primary_payout'=>0]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$this->adminId(),'action'=>'payment.gateway.disable','entity_type'=>'payment_gateway_setting','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'disabled'=>true]);
    }

    public function setGatewayPrimaryPayout($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Live payout gateway selection is locked until legal and provider approval.',403);
        $db=db_connect(); $db->transBegin();
        try {
            $gateway=$db->query('SELECT * FROM payment_gateway_settings WHERE id=? AND is_active=1 AND supports_payouts=1 FOR UPDATE',[(int)$id])->getRowArray();
            if(!$gateway) { $db->transRollback(); return $this->failNotFound('Active payout-capable gateway not found.'); }
            $db->table('payment_gateway_settings')->update(['is_primary_payout'=>0]);
            $db->table('payment_gateway_settings')->where('id',(int)$id)->update(['is_primary_payout'=>1]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'payment.gateway.primary_payout','entity_type'=>'payment_gateway_setting','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Primary payout gateway update failed.');
            $db->transCommit();
            return $this->respond(['success'=>true]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Primary payout gateway update failed: '.$e->getMessage());
            return $this->failServerError('Could not select primary payout gateway.');
        }
    }

    public function setUpiSettingActive($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[];
        $active=!empty($d['is_active']) && \App\Libraries\MoneyFeaturePolicy::isEnabled();
        $db=db_connect();
        $db->table('upi_payment_settings')->where('id',(int)$id)->update(['is_active'=>$active?1:0,'updated_by'=>$admin]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'payment.upi.active','entity_type'=>'upi_setting','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'is_active'=>$active]);
    }

    public function setUpiSettingPrimary($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Live UPI selection is locked until approval.',403);
        $db=db_connect(); $db->transBegin();
        $row=$db->table('upi_payment_settings')->where('id',(int)$id)->where('is_active',1)->get()->getRowArray();
        if(!$row) { $db->transRollback(); return $this->failNotFound('Active UPI setting not found.'); }
        $db->table('upi_payment_settings')->update(['is_primary'=>0]);
        $db->table('upi_payment_settings')->where('id',(int)$id)->update(['is_primary'=>1,'updated_by'=>$admin]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not set primary UPI.'); }
        $db->transCommit();
        return $this->respond(['success'=>true]);
    }

    public function reorderUpiSetting($id)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $order=(int)($d['sort_order']??$d['sortOrder']??0);
        db_connect()->table('upi_payment_settings')->where('id',(int)$id)->update(['sort_order'=>$order,'updated_by'=>$admin]);
        return $this->respond(['success'=>true,'sort_order'=>$order]);
    }

    public function upiRotationSetting()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $row=db_connect()->table('upi_rotation_settings')->orderBy('id','ASC')->get()->getRowArray();
        return $this->respond(['setting'=>$row??['id'=>null,'rotate_usage'=>0]]);
    }

    public function updateUpiRotationSetting($id=null)
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $rotate=!empty($d['rotate_usage']??$d['rotateUsage']);
        if(!$id) return $this->failValidationErrors('Select a UPI rotation setting first.');
        db_connect()->table('upi_rotation_settings')->where('id',(int)$id)->update(['rotate_usage'=>$rotate?1:0,'updated_by'=>$this->adminId()]);
        return $this->respond(['success'=>true,'rotate_usage'=>$rotate]);
    }

    public function monthlyDepositReport()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $month=substr(trim((string)$this->request->getGet('month')),0,7);
        if(!preg_match('/^\d{4}-\d{2}$/',$month)) return $this->failValidationErrors('Month must use YYYY-MM format.');
        $start=$month.'-01 00:00:00'; $end=date('Y-m-d H:i:s',strtotime($start.' +1 month'));
        $rows=db_connect()->query(
            "SELECT p.id AS player_id,p.username,u.email AS user_email,COUNT(d.id) AS deposit_count,
                    SUM(d.amount_paise) AS total_deposited_paise,
                    SUM(CASE WHEN d.method='manual_upi' THEN d.amount_paise ELSE 0 END) AS total_manual_upi_paise,
                    SUM(CASE WHEN d.method='gateway' THEN d.amount_paise ELSE 0 END) AS total_gateway_paise,
                    MAX(d.created_at) AS last_deposit_at
             FROM deposit_requests d JOIN users u ON u.id=d.user_id
             LEFT JOIN player_profiles p ON p.user_id=u.id
             WHERE d.status='approved' AND d.created_at>=? AND d.created_at<?
             GROUP BY p.id,p.username,u.email
             ORDER BY total_deposited_paise DESC LIMIT 500",
            [$start,$end]
        )->getResultArray();
        return $this->respond(['month'=>$month,'report'=>$rows]);
    }

    public function monthlyDepositReportSummary()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $month=substr(trim((string)$this->request->getGet('month')),0,7);
        if(!preg_match('/^\d{4}-\d{2}$/',$month)) return $this->failValidationErrors('Month must use YYYY-MM format.');
        $start=$month.'-01 00:00:00'; $end=date('Y-m-d H:i:s',strtotime($start.' +1 month'));
        $row=db_connect()->query(
            "SELECT COUNT(DISTINCT user_id) AS depositor_count,COUNT(*) AS deposit_count,
                    COALESCE(SUM(amount_paise),0) AS total_deposited_paise,
                    COALESCE(SUM(CASE WHEN method='manual_upi' THEN amount_paise ELSE 0 END),0) AS total_manual_upi_paise,
                    COALESCE(SUM(CASE WHEN method='gateway' THEN amount_paise ELSE 0 END),0) AS total_gateway_paise
             FROM deposit_requests WHERE status='approved' AND created_at>=? AND created_at<?",
            [$start,$end]
        )->getRowArray();
        return $this->respond(['month'=>$month,'summary'=>$row]);
    }

    public function monthlyDepositReportExport()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $month=substr(trim((string)$this->request->getGet('month')),0,7);
        if(!preg_match('/^\d{4}-\d{2}$/',$month)) return $this->failValidationErrors('Month must use YYYY-MM format.');
        $start=$month.'-01 00:00:00'; $end=date('Y-m-d H:i:s',strtotime($start.' +1 month'));
        $rows=db_connect()->query(
            "SELECT p.username,u.email AS user_email,d.method,d.amount_paise,d.net_amount_paise,d.created_at AS deposited_at
             FROM deposit_requests d JOIN users u ON u.id=d.user_id
             LEFT JOIN player_profiles p ON p.user_id=u.id
             WHERE d.status='approved' AND d.created_at>=? AND d.created_at<?
             ORDER BY d.created_at DESC",
            [$start,$end]
        )->getResultArray();
        return $this->respond(['month'=>$month,'rows'=>$rows]);
    }

    public function recordCashDeposit()
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Manual cash wallet credit is disabled until legal and operational approval.',403);
        $d=$this->request->getJSON(true)??[];
        $userId=(int)($d['user_id']??$d['userId']??0);
        $playerEmail=strtolower(trim((string)($d['player_email']??$d['playerEmail']??'')));
        if($userId<1 && filter_var($playerEmail,FILTER_VALIDATE_EMAIL)) { $matched=db_connect()->table('users')->select('id')->where('email',$playerEmail)->get()->getRowArray(); $userId=(int)($matched['id']??0); }
        $amount=(int)($d['amount_paise']??round((float)($d['amount']??0)*100));
        $note=trim((string)($d['note']??''));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        $receipt=trim((string)($d['receipt_reference']??$d['receiptReference']??''));
        if($userId<1 || $amount<1 || strlen($note)<3 || strlen($key)<8 || strlen($key)>65 || strlen($receipt)<4 || strlen($receipt)>60) {
            return $this->failValidationErrors('Enter a valid player, amount, note, receipt reference and Idempotency-Key.');
        }
        $normalizedReceipt=strtoupper(preg_replace('/[^A-Z0-9]/','',$receipt));
        if(strlen($normalizedReceipt)<4) return $this->failValidationErrors('Receipt reference must contain at least 4 letters or numbers.');
        $utr='CASH-'.$normalizedReceipt;
        $db=db_connect(); $db->transBegin();
        try {
            $existing=$db->table('deposit_requests')->where('utr_number',$utr)->get()->getRowArray();
            if($existing) { $db->transCommit(); return $this->respond(['success'=>true,'already_processed'=>true,'deposit_id'=>(int)$existing['id']]); }
            $user=$db->table('users')->where('id',$userId)->where('status','active')->get()->getRowArray();
            if(!$user || empty($user['email_verified_at'])) { $db->transRollback(); return $this->fail('Active player with verified email required.',409); }
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$userId])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Player wallet unavailable.',409); }
            $settings=$db->table('economy_settings')->where('id',1)->get()->getRowArray();
            $minimum=(int)($settings['min_deposit_paise']??1000); $maximum=(int)($settings['max_deposit_paise']??20000000);
            if($amount<$minimum || $amount>$maximum) { $db->transRollback(); return $this->failValidationErrors('Cash deposit amount is outside the configured range.'); }
            $balance=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise']+(int)$wallet['bonus_paise']+$amount;
            $db->table('deposit_requests')->insert([
                'user_id'=>$userId,'amount_paise'=>$amount,'fee_paise'=>0,'net_amount_paise'=>$amount,
                'method'=>'manual_cash','status'=>'approved','utr_number'=>$utr,
                'proof_url'=>null,'reviewed_by'=>$admin,'reviewed_at'=>date('Y-m-d H:i:s'),
            ]);
            $depositId=(int)$db->insertID();
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>(int)$wallet['deposit_paise']+$amount]);
            $db->table('wallet_ledger')->insert([
                'wallet_account_id'=>$wallet['id'],'user_id'=>$userId,'entry_type'=>'deposit','amount_paise'=>$amount,
                'balance_after_paise'=>$balance,'deposit_delta_paise'=>$amount,'winnings_delta_paise'=>0,'bonus_delta_paise'=>0,
                'reference_type'=>'deposit_request','reference_id'=>$depositId,'idempotency_key'=>'cash-deposit:'.$key,
                'description'=>substr('Admin received physical cash: '.$note.' Ref '.$receipt,0,255),
            ]);
            $profile=$db->table('player_profiles')->select('id')->where('user_id',$userId)->get()->getRowArray();
            if($profile) $db->table('notifications')->insert(['player_id'=>$profile['id'],'title'=>'Cash deposit credited','message'=>'₹'.number_format($amount/100,2).' was added to your wallet.','type'=>'success']);
            $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'wallet.cash_deposit.record','entity_type'=>'deposit_request','entity_id'=>$depositId,'metadata'=>json_encode(['receipt_reference'=>$receipt,'note'=>$note])]);
            if($db->transStatus()===false) throw new \RuntimeException('Cash deposit transaction failed.');
            $db->transCommit();
            return $this->respondCreated(['success'=>true,'deposit_id'=>$depositId,'amount_paise'=>$amount]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Cash deposit record failed: '.$e->getMessage());
            return $this->failServerError('Could not record cash deposit.');
        }
    }


}
