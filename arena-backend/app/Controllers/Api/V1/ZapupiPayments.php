<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class ZapupiPayments extends ResourceController
{
    protected $format='json';

    private function decryptApiKey(string $encoded): ?string
    {
        $key=getenv('ARENA_CREDENTIAL_ENCRYPTION_KEY');
        if(!$key) return null;
        $raw=base64_decode($encoded,true);
        if($raw===false || strlen($raw)<29) return null;
        $iv=substr($raw,0,12); $tag=substr($raw,12,16); $cipher=substr($raw,28);
        $plain=openssl_decrypt($cipher,'aes-256-gcm',hash('sha256',$key,true),OPENSSL_RAW_DATA,$iv,$tag);
        return $plain===false?null:$plain;
    }

    private function postJson(string $url,array $payload): array
    {
        $ch=curl_init($url);
        curl_setopt_array($ch,[
            CURLOPT_POST=>true,
            CURLOPT_RETURNTRANSFER=>true,
            CURLOPT_HTTPHEADER=>['Content-Type: application/json'],
            CURLOPT_POSTFIELDS=>json_encode($payload),
            CURLOPT_CONNECTTIMEOUT=>5,
            CURLOPT_TIMEOUT=>15,
            CURLOPT_SSL_VERIFYPEER=>true,
            CURLOPT_SSL_VERIFYHOST=>2,
        ]);
        $body=curl_exec($ch);
        $status=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);
        $error=curl_error($ch);
        curl_close($ch);
        if($body===false) throw new \RuntimeException('Payment provider request failed: '.$error);
        $json=json_decode($body,true);
        return ['status'=>$status,'json'=>is_array($json)?$json:[]];
    }

    public function createOrder()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true') return $this->fail('Verify your email before making a deposit.',403);
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('ZapUPI payments are disabled until legal and merchant approval.',403);
        $mode=db_connect()->table('deposit_mode_settings')->where('mode_key','deposit')->get()->getRowArray();
        $config=$mode && !empty($mode['config'])?json_decode($mode['config'],true):[];
        if(!$mode || !(int)$mode['is_enabled'] || ($config['mode']??'')!=='zapupi') return $this->fail('ZapUPI deposits are not enabled by the administrator.',403);
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $data=$this->request->getJSON(true)??[];
        $amount=(int)($data['amount_paise']??0);
        $db=db_connect();
        $limits=$db->query('SELECT min_deposit_paise,max_deposit_paise,deposit_fee_basis_points FROM economy_settings WHERE id=1')->getRowArray();
        if($amount<(int)$limits['min_deposit_paise'] || $amount>(int)$limits['max_deposit_paise']) return $this->failValidationErrors('Deposit amount is outside the configured limits.');
        $gateway=$db->table('payment_gateway_settings')->where('provider','zapupi')->where('is_active',1)->where('mode','live')->where('supports_deposits',1)->orderBy('is_primary','DESC')->get()->getRowArray();
        if(!$gateway) return $this->fail('No active live ZapUPI gateway is configured.',503);
        $apiKey=$this->decryptApiKey((string)($gateway['api_key_encrypted']??''));
        if(!$apiKey) return $this->fail('ZapUPI credentials or server encryption key are missing.',503);

        $base=rtrim((string)getenv('ARENA_API_BASE_URL'),'/');
        $webBase=rtrim((string)getenv('ARENA_WEB_BASE_URL'),'/');
        if(!$base || !$webBase || !str_starts_with($base,'https://') || !str_starts_with($webBase,'https://')) return $this->fail('Secure API and website base URLs must be configured on the server.',503);
        $fee=(int)floor($amount*(int)$limits['deposit_fee_basis_points']/10000);
        $db->table('deposit_requests')->insert(['user_id'=>$uid,'amount_paise'=>$amount,'fee_paise'=>$fee,'net_amount_paise'=>$amount-$fee,'method'=>'gateway','status'=>'pending','gateway_provider'=>'zapupi']);
        $depositId=(int)$db->insertID();
        $orderId='arena_'.$depositId;
        // Persist the provider order reference before the network call so an early
        // provider callback can resolve the pending deposit without a race.
        $db->table('deposit_requests')->where('id',$depositId)->update(['gateway_order_id'=>$orderId]);
        $webhook=$base.'/api/v1/payments/zapupi/webhook?gateway_id='.(int)$gateway['id'];
        $user=db_connect()->table('users')->select('email')->where('id',$uid)->get()->getRowArray();
        try {
            $result=$this->postJson('https://pay.zapupi.com/api/create-order',[
                'zap_key'=>$apiKey,
                'order_id'=>$orderId,
                'amount'=>number_format($amount/100,2,'.',''),
                'remark'=>'Arena League wallet deposit | '.($user['email']??'player'),
                'webhook_url'=>$webhook,
                'success_url'=>$webBase.'/wallet?deposit=return',
                'failed_url'=>$webBase.'/wallet?deposit=failed',
                'timeout_url'=>$webBase.'/wallet?deposit=timeout',
            ]);
            $json=$result['json'];
            $checkout=(string)($json['payment_url']??'');
            if($result['status']<200 || $result['status']>=300 || ($json['status']??'')!=='success' || !str_starts_with($checkout,'https://pay.zapupi.com/')) {
                throw new \RuntimeException((string)($json['message']??'ZapUPI did not return a valid checkout URL.'));
            }
            $db->table('deposit_requests')->where('id',$depositId)->update(['gateway_order_id'=>$orderId]);
            $db->table('payment_gateway_settings')->where('id',$gateway['id'])->set('usage_count','usage_count+1',false)->update(['last_used_at'=>date('Y-m-d H:i:s')]);
            return $this->respondCreated(['id'=>$depositId,'status'=>'pending','provider'=>'zapupi','order_id'=>$orderId,'checkout_url'=>$checkout]);
        } catch(\Throwable $e) {
            // A network timeout can happen after the provider created the order.
            // Keep the deposit pending so a verified status callback/reconciliation
            // can settle it; never reject or credit based only on the client response.
            log_message('error','ZapUPI order creation outcome is uncertain for '.$orderId.': '.$e->getMessage());
            return $this->fail('Payment order status is being checked. Refresh wallet history before retrying.',502);
        }
    }

    public function webhook()
    {
        // ZapUPI callbacks are not signed in the provider contract currently used by
        // Arena League. Treat them only as a hint and independently query Order Status.
        $transactionStarted=false;
        $respond=fn()=> $this->response->setStatusCode(200)->setJSON(['status'=>'ok']);
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $respond();
        $gatewayId=(int)$this->request->getGet('gateway_id');
        $body=$this->request->getJSON(true)??[];
        $orderId=trim((string)($body['order_id']??''));
        $incoming=strtolower(trim((string)($body['status']??'')));
        if(!$gatewayId || $orderId==='' || !in_array($incoming,['success','failed'],true)) return $respond();
        $db=db_connect();
        $gateway=$db->table('payment_gateway_settings')->where('id',$gatewayId)->where('provider','zapupi')->where('is_active',1)->where('mode','live')->get()->getRowArray();
        if(!$gateway) return $respond();
        $apiKey=$this->decryptApiKey((string)($gateway['api_key_encrypted']??''));
        if(!$apiKey) return $respond();
        try {
            $status=$this->postJson('https://pay.zapupi.com/api/order-status',['zap_key'=>$apiKey,'order_id'=>$orderId]);
            $confirmation=$status['json']; $data=$confirmation['data']??[];
            if($status['status']<200 || $status['status']>=300 || ($confirmation['status']??'')!=='success' || (string)($data['order_id']??'')!==$orderId) return $respond();
            $deposit=$db->table('deposit_requests')->where('gateway_order_id',$orderId)->where('gateway_provider','zapupi')->get()->getRowArray();
            if(!$deposit || $deposit['status']!=='pending' || (int)$deposit['user_id']<1) return $respond();
            $expected=(int)$deposit['amount_paise'];
            $actual=(int)round(((float)($data['amount']??0))*100);
            $paid=(int)round(((float)($data['pay_amount']??$data['amount']??0))*100);
            if($actual!==$expected || $paid!==$expected) return $respond();
            if(strtolower((string)($data['environment']??$body['environment']??''))==='test') return $respond();
            $confirmed=strtolower((string)($data['status']??''));
            if($confirmed!==$incoming) return $respond();

            $eventKey=hash('sha256',$orderId.'|'.$confirmed.'|'.(string)($data['txn_id']??$body['txn_id']??''));
            $db->transBegin(); $transactionStarted=true;
            $already=$db->table('payment_webhook_events')->where('provider','zapupi')->where('event_key',$eventKey)->countAllResults();
            if($already) { $db->transRollback(); $transactionStarted=false; return $respond(); }
            $db->table('payment_webhook_events')->insert(['provider'=>'zapupi','event_key'=>$eventKey,'order_reference'=>$orderId,'payload_hash'=>hash('sha256',(string)$this->request->getBody()),'processing_status'=>'received']);
            $locked=$db->query('SELECT * FROM deposit_requests WHERE id=? FOR UPDATE',[(int)$deposit['id']])->getRowArray();
            if(!$locked || $locked['status']!=='pending') { $db->table('payment_webhook_events')->where('event_key',$eventKey)->update(['processing_status'=>'ignored','processed_at'=>date('Y-m-d H:i:s')]); $db->transCommit(); $transactionStarted=false; return $respond(); }
            if($confirmed==='success' && $incoming==='success') {
                $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$locked['user_id']])->getRowArray();
                if(!$wallet) throw new \RuntimeException('Wallet account missing for deposit');
                $net=(int)$locked['net_amount_paise'];
                $newDeposit=(int)$wallet['deposit_paise']+$net;
                $total=$newDeposit+(int)$wallet['winnings_paise']+(int)$wallet['bonus_paise'];
                $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit]);
                $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$locked['user_id'],'entry_type'=>'deposit','amount_paise'=>$net,'balance_after_paise'=>$total,'deposit_delta_paise'=>$net,'winnings_delta_paise'=>0,'bonus_delta_paise'=>0,'reference_type'=>'deposit_request','reference_id'=>$locked['id'],'idempotency_key'=>'dg:'.(int)$locked['id'],'description'=>'ZapUPI verified wallet deposit']);
                $db->table('deposit_requests')->where('id',$locked['id'])->update(['status'=>'approved','gateway_txn_id'=>(string)($data['txn_id']??$body['txn_id']??$orderId),'reviewed_at'=>date('Y-m-d H:i:s')]);
                $db->table('payment_webhook_events')->where('provider','zapupi')->where('event_key',$eventKey)->update(['processing_status'=>'verified','processed_at'=>date('Y-m-d H:i:s')]);
            } else {
                $db->table('deposit_requests')->where('id',$locked['id'])->update(['status'=>'rejected','gateway_txn_id'=>(string)($data['txn_id']??$orderId)]);
                $db->table('payment_webhook_events')->where('provider','zapupi')->where('event_key',$eventKey)->update(['processing_status'=>'verified','processed_at'=>date('Y-m-d H:i:s')]);
            }
            if($db->transStatus()===false) throw new \RuntimeException('Webhook settlement transaction failed');
            $db->transCommit();
            $transactionStarted=false;
        } catch(\Throwable $e) {
            if($transactionStarted) $db->transRollback();
            log_message('error','ZapUPI webhook verification failed: '.$e->getMessage());
        }
        return $respond();
    }
}
