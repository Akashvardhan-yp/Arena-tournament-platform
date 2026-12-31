<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;
class AdminCouponOrders extends ResourceController
{
    protected $format='json';
    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','wallet_approvals')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function index()
    {
        if(!$this->actor()) return $this->failForbidden('Wallet approvals permission required.');
        $rows=db_connect()->table('coupon_orders o')->select('o.*,b.name AS brand_name,p.username,u.email')->join('coupon_brands b','b.id=o.brand_id')->join('player_profiles p','p.id=o.player_id')->join('users u','u.id=p.user_id')->orderBy('o.id','DESC')->limit(200)->get()->getResultArray();
        return $this->respond(['orders'=>$rows]);
    }
    public function fulfill($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Wallet approvals permission required.');
        $code=trim((string)(($this->request->getJSON(true)??[])['redeem_code']??''));
        if(strlen($code)<4 || strlen($code)>120) return $this->failValidationErrors('Provide the coupon redeem code.');
        $db=db_connect(); $db->transBegin();
        $order=$db->query('SELECT * FROM coupon_orders WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
        if(!$order || $order['status']!=='pending') { $db->transRollback(); return $this->fail('Coupon order is not pending.',409); }
        $db->table('coupon_orders')->where('id',(int)$id)->update(['status'=>'fulfilled','redeem_code'=>$code]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'coupon_order.fulfill','entity_type'=>'coupon_order','entity_id'=>(int)$id]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not fulfill coupon order.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'status'=>'fulfilled']);
    }
    public function reject($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Wallet approvals permission required.');
        $db=db_connect(); $db->transBegin();
        try {
            $order=$db->query('SELECT * FROM coupon_orders WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$order || $order['status']!=='pending') { $db->transRollback(); return $this->fail('Coupon order is not pending.',409); }
            $profile=$db->table('player_profiles')->where('id',$order['player_id'])->get()->getRowArray();
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$profile['user_id']])->getRowArray();
            if(!$wallet) throw new \RuntimeException('Wallet missing for coupon refund');
            $deposit=(int)$order['wallet_deposit_paise']; $winnings=(int)$order['wallet_winnings_paise'];
            $newDeposit=(int)$wallet['deposit_paise']+$deposit; $newWinnings=(int)$wallet['winnings_paise']+$winnings;
            $total=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$profile['user_id'],'entry_type'=>'admin_adjustment','amount_paise'=>$deposit+$winnings,'balance_after_paise'=>$total,'deposit_delta_paise'=>$deposit,'winnings_delta_paise'=>$winnings,'bonus_delta_paise'=>0,'reference_type'=>'coupon_order','reference_id'=>(int)$id,'idempotency_key'=>'coupon-refund:'.(int)$id,'description'=>'Rejected coupon order refund']);
            $db->table('coupon_orders')->where('id',(int)$id)->update(['status'=>'rejected','refunded_at'=>date('Y-m-d H:i:s')]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'coupon_order.reject_refund','entity_type'=>'coupon_order','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Coupon refund transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>'rejected','refunded_paise'=>$deposit+$winnings]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Coupon refund failed: '.$e->getMessage());
            return $this->failServerError('Could not reject coupon order.');
        }
    }
}
