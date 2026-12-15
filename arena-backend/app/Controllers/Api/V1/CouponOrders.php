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
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true' || getenv('ARENA_LIVE_MONEY_ENABLED')!=='true') return $this->fail('Verified email and live-money approval are required for coupon purchases.',403);
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[]; $brand=(int)($d['brand_id']??0); $amount=(int)($d['amount_paise']??0); $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if($brand<1 || $amount<1 || strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Brand, amount and Idempotency-Key are required.');
        $db=db_connect(); $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        if(!$db->table('coupon_brands')->where('id',$brand)->where('is_active',1)->countAllResults()) return $this->failNotFound('Coupon brand not found.');
        $db->transBegin();
        try {
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Wallet unavailable.',409); }
            $spendable=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise'];
            if($spendable<$amount) { $db->transRollback(); return $this->fail('Insufficient spendable wallet balance.',409); }
            $deposit=min((int)$wallet['deposit_paise'],$amount); $winnings=$amount-$deposit;
            $newDeposit=(int)$wallet['deposit_paise']-$deposit; $newWinnings=(int)$wallet['winnings_paise']-$winnings;
            $total=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
            $db->table('coupon_orders')->insert(['player_id'=>$pid,'brand_id'=>$brand,'amount_paise'=>$amount,'status'=>'pending','wallet_deposit_paise'=>$deposit,'wallet_winnings_paise'=>$winnings]);
            $orderId=(int)$db->insertID();
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'shop_purchase','amount_paise'=>-$amount,'balance_after_paise'=>$total,'deposit_delta_paise'=>-$deposit,'winnings_delta_paise'=>-$winnings,'bonus_delta_paise'=>0,'reference_type'=>'coupon_order','reference_id'=>$orderId,'idempotency_key'=>'co:'.hash('sha256',$key),'description'=>'Coupon purchase']);
            $payload=['success'=>true,'order_id'=>$orderId,'status'=>'pending'];
            $db->table('idempotency_keys')->insert(['user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'coupon_order','response_json'=>json_encode($payload)]);
            if($db->transStatus()===false) throw new \RuntimeException('Coupon order transaction failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Coupon order failed: '.$e->getMessage());
            return $this->failServerError('Could not create coupon order.');
        }
    }
}
