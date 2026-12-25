<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class AdminCouponBrands extends ResourceController
{
    protected $format='json';

    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','wallet_approvals')->countAllResults()>0;
        return ($active&&$granted)?$uid:0;
    }

    public function index()
    {
        if(!$this->actor()) return $this->failForbidden('Wallet approval permission required.');
        return $this->respond(['brands'=>db_connect()->table('coupon_brands')->orderBy('sort_order')->orderBy('name')->get()->getResultArray()]);
    }

    public function save($id=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Wallet approval permission required.');
        $d=$this->request->getJSON(true)??[];
        $name=trim((string)($d['name']??''));
        $discount=(float)($d['discount_percent']??$d['discountPercent']??0);
        $coins=max(0,(int)($d['coins_per_ten_rupees']??$d['coinsPerTenRupees']??0));
        $minimum=(float)($d['min_amount']??$d['minAmount']??10);
        $maximum=(float)($d['max_amount']??$d['maxAmount']??5000);
        if(strlen($name)<2 || strlen($name)>120 || $discount<0 || $discount>100 || $minimum<1 || $maximum<$minimum || $maximum>1000000) {
            return $this->failValidationErrors('Enter a valid brand name, discount and amount range.');
        }
        $logo=trim((string)($d['logo_url']??$d['logoUrl']??''));
        if($logo!=='' && (!filter_var($logo,FILTER_VALIDATE_URL) || !str_starts_with($logo,'https://'))) return $this->failValidationErrors('Coupon logo URL must use HTTPS.');
        $row=[
            'name'=>$name,'logo_url'=>$logo?:null,'discount_percent'=>$discount,
            'coins_per_ten_rupees'=>$coins,'min_amount'=>$minimum,'max_amount'=>$maximum,
            'sort_order'=>(int)($d['sort_order']??$d['sortOrder']??0),
            'in_stock'=>array_key_exists('in_stock',$d)?(!empty($d['in_stock'])?1:0):(!empty($d['inStock'])?1:0),
            'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):(array_key_exists('isActive',$d)?(!empty($d['isActive'])?1:0):1),
        ];
        $db=db_connect();
        if($id) {
            if(!$db->table('coupon_brands')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Coupon brand not found.');
            $db->table('coupon_brands')->where('id',(int)$id)->update($row);
        } else {
            $db->table('coupon_brands')->insert($row);
            $id=(int)$db->insertID();
        }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'coupon.brand.save','entity_type'=>'coupon_brand','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function delete($id=null)
    {
        if(!$this->actor()) return $this->failForbidden('Wallet approval permission required.');
        $db=db_connect();
        if(!$db->table('coupon_brands')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Coupon brand not found.');
        $db->table('coupon_brands')->where('id',(int)$id)->update(['is_active'=>0,'in_stock'=>0]);
        return $this->respond(['success'=>true,'archived'=>true]);
    }

    public function setActive($id)
    {
        if(!$this->actor()) return $this->failForbidden('Wallet approval permission required.');
        $active=(int)!empty(($this->request->getJSON(true)??[])['is_active']??($this->request->getJSON(true)??[])['isActive']??false);
        db_connect()->table('coupon_brands')->where('id',(int)$id)->update(['is_active'=>$active]);
        return $this->respond(['success'=>true,'is_active'=>$active]);
    }

    public function setStock($id)
    {
        if(!$this->actor()) return $this->failForbidden('Wallet approval permission required.');
        $d=$this->request->getJSON(true)??[];
        $stock=(int)!empty($d['in_stock']??$d['inStock']??false);
        db_connect()->table('coupon_brands')->where('id',(int)$id)->update(['in_stock'=>$stock]);
        return $this->respond(['success'=>true,'in_stock'=>$stock]);
    }
}
