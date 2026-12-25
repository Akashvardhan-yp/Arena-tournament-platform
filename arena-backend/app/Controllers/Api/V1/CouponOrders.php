<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class CouponOrders extends ResourceController
{
    protected $format='json';
    private function playerId(int $uid): int
    {
        $r=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($r['id']??0);
    }
    public function brands()
    {
        return $this->respond(['brands'=>db_connect()->table('coupon_brands')->where('is_active',1)->orderBy('name')->get()->getResultArray()]);
    }
    public function orders()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        return $this->respond(['orders'=>db_connect()->table('coupon_orders o')->select('o.*,b.name AS brand_name,b.logo_url')->join('coupon_brands b','b.id=o.brand_id')->where('o.player_id',$pid)->orderBy('o.id','DESC')->limit(100)->get()->getResultArray()]);
    }
    public function create()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true' || !\App\Libraries\MoneyFeaturePolicy::isEnabled()) {
            return $this->fail('Verified email and live-money approval are required for coupon purchases.',403);
        }
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[];
        $brandId=(int)($d['brand_id']??0);
        $faceAmount=(int)($d['face_amount_paise']??$d['amount_paise']??0);
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if($brandId<1 || $faceAmount<1 || strlen($key)<8 || strlen($key)>100) {
            return $this->failValidationErrors('Brand, face amount and Idempotency-Key are required.');
        }

        $db=db_connect();
        $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['operation']!=='coupon_order') return $this->fail('Idempotency key was already used for another operation.',409);
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        if($old) return $this->fail('This coupon request is already being processed. Retry with the same key.',409);

        $brand=$db->table('coupon_brands')->where('id',$brandId)->where('is_active',1)->where('in_stock',1)->get()->getRowArray();
        if(!$brand) return $this->failNotFound('Coupon brand is inactive or out of stock.');
        $faceRupees=$faceAmount/100;
        $minimum=(float)($brand['min_amount']??10);
        $maximum=(float)($brand['max_amount']??5000);
        if($faceRupees<$minimum || $faceRupees>$maximum) {
            return $this->failValidationErrors('Selected coupon value is outside this brand’s allowed range.');
        }
        $discount=max(0.0,min(100.0,(float)($brand['discount_percent']??0)));
        $charge=(int)round($faceAmount*(100-$discount)/100);
        if($charge<1) return $this->failValidationErrors('Discounted coupon amount is invalid.');
        $deliveryEmail=strtolower(trim((string)($d['delivery_email']??'')));
        if($deliveryEmail==='' ) {
            $user=$db->table('users')->select('email')->where('id',$uid)->get()->getRowArray();
            $deliveryEmail=strtolower((string)($user['email']??''));
        }
        if(!filter_var($deliveryEmail,FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Enter a valid coupon delivery email.');
        $clientRef=substr(trim((string)($d['client_ref']??$key)),0,120);

        $db->transBegin();
        try {
            $brandLocked=$db->query('SELECT * FROM coupon_brands WHERE id=? AND is_active=1 AND in_stock=1 FOR UPDATE',[$brandId])->getRowArray();
            if(!$brandLocked) { $db->transRollback(); return $this->failNotFound('Coupon brand is inactive or out of stock.'); }
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Wallet unavailable.',409); }
            // Recheck after locking the wallet so simultaneous retries return
            // the first committed response rather than attempting another debit.
            $replayed=$db->query('SELECT operation,response_json FROM idempotency_keys WHERE user_id=? AND idempotency_key=? FOR UPDATE',[$uid,$key])->getRowArray();
            if($replayed) {
                $db->transRollback();
                if($replayed['operation']!=='coupon_order') return $this->fail('Idempotency key was already used for another operation.',409);
                if($replayed['response_json']) return $this->respond(json_decode($replayed['response_json'],true));
                return $this->fail('This coupon request is already being processed. Retry with the same key.',409);
            }
            $spendable=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise'];
            if($spendable<$charge) { $db->transRollback(); return $this->fail('Insufficient spendable wallet balance.',409); }
            $deposit=min((int)$wallet['deposit_paise'],$charge);
            $winnings=$charge-$deposit;
            $newDeposit=(int)$wallet['deposit_paise']-$deposit;
            $newWinnings=(int)$wallet['winnings_paise']-$winnings;
            $balance=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
            $db->table('coupon_orders')->insert([
                'player_id'=>$pid,'brand_id'=>$brandId,'amount_paise'=>$charge,'face_amount_paise'=>$faceAmount,
                'discount_percent'=>$discount,'payment_method'=>'wallet','coins_spent'=>0,'cash_spent_paise'=>$charge,
                'delivery_email'=>$deliveryEmail,'client_ref'=>$clientRef,'status'=>'pending',
                'wallet_deposit_paise'=>$deposit,'wallet_winnings_paise'=>$winnings,
            ]);
            $orderId=(int)$db->insertID();
            $db->table('wallet_ledger')->insert([
                'wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'shop_purchase',
                'amount_paise'=>-$charge,'balance_after_paise'=>$balance,'deposit_delta_paise'=>-$deposit,
                'winnings_delta_paise'=>-$winnings,'bonus_delta_paise'=>0,'reference_type'=>'coupon_order',
                'reference_id'=>$orderId,'idempotency_key'=>'co:'.hash('sha256',$key),
                'description'=>'Coupon order purchase',
            ]);
            $db->table('notifications')->insert([
                'player_id'=>$pid,'title'=>'Coupon order submitted',
                'message'=>'Your coupon order is waiting for fulfilment by Arena League.',
                'type'=>'info',
            ]);
            $payload=['success'=>true,'order_id'=>$orderId,'status'=>'pending','amount_paise'=>$charge,'face_amount_paise'=>$faceAmount];
            $db->table('idempotency_keys')->insert([
                'user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'coupon_order','response_json'=>json_encode($payload),
            ]);
            if($db->transStatus()===false) throw new \RuntimeException('Coupon order transaction failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback();
            log_message('error','Coupon order failed: '.$e->getMessage());
            return $this->failServerError('Could not create coupon order.');
        }
    }

}
