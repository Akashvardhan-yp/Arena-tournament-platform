<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;
class AdminArenaPass extends ResourceController
{
    protected $format='json';
    private function admin(): int { return $this->request->getHeaderLine('X-Arena-Authenticated-Role')==='admin'?(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'):0; }
    public function plans()
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        $db=db_connect(); $rows=$db->table('arena_pass_plans')->orderBy('sort_order')->get()->getResultArray();
        foreach($rows as &$row) { $row['durations']=$db->table('arena_pass_plan_durations')->where('plan_id',$row['id'])->orderBy('duration_months')->get()->getResultArray(); $row['perks']=$db->table('arena_pass_perks')->where('plan_id',$row['id'])->orderBy('sort_order')->get()->getResultArray(); }
        return $this->respond(['plans'=>$rows,'milestones'=>$db->table('arena_pass_milestone_rewards')->orderBy('milestone_months')->get()->getResultArray()]);
    }
    public function savePlan($id=null)
    {
        $admin=$this->admin();
        if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[];
        $name=trim((string)($d['name']??''));
        $price=(int)($d['price_paise']??0);
        $isFree=!empty($d['is_free_tier']);
        $tierKey=strtolower(trim((string)($d['tier_key']??'normal')));
        if(!in_array($tierKey,['normal','pass','pro','elite'],true)) return $this->failValidationErrors('Select a valid Arena Pass tier.');
        if(strlen($name)<2 || strlen($name)>120 || $price<0 || (!$isFree && $price<1)) return $this->failValidationErrors('Plan name and a valid positive price are required unless this is a free tier.');
        $row=[
            'name'=>$name,
            'tier_key'=>$tierKey,
            'price_paise'=>$price,
            'billing_period'=>substr((string)($d['billing_period']??'monthly'),0,30),
            'discount_percent'=>max(0,min(100,(float)($d['discount_percent']??10))),
            'discount_cap_paise'=>max(0,(int)($d['discount_cap_paise']??2000)),
            'monthly_coupon_count'=>max(0,min(24,(int)($d['monthly_coupon_count']??3))),
            'monthly_coupon_value_paise'=>max(0,(int)($d['monthly_coupon_value_paise']??1000)),
            'early_access_minutes'=>max(0,min(1440,(int)($d['early_access_minutes']??30))),
            'discounted_entries_per_month'=>max(0,min(31,(int)($d['discounted_entries_per_month']??0))),
            'badge_label'=>substr(trim((string)($d['badge_label']??'')),0,80),
            'badge_style'=>substr(trim((string)($d['badge_style']??'gradient-violet-blue')),0,80),
            'is_most_popular'=>!empty($d['is_most_popular'])?1:0,
            'is_free_tier'=>$isFree?1:0,
            'has_exclusive_tournaments'=>!empty($d['has_exclusive_tournaments'])?1:0,
            'has_leaderboard'=>!empty($d['has_leaderboard'])?1:0,
            'has_partner_deals'=>!empty($d['has_partner_deals'])?1:0,
            'has_priority_notifications'=>!empty($d['has_priority_notifications'])?1:0,
            'has_profile_customization'=>!empty($d['has_profile_customization'])?1:0,
            'daily_withdrawal_cap_paise'=>max(0,(int)($d['daily_withdrawal_cap_paise']??0)),
            'daily_withdrawal_request_cap'=>max(0,min(100,(int)($d['daily_withdrawal_request_cap']??0))),
            'sunday_special_join_cap'=>max(0,min(100,(int)($d['sunday_special_join_cap']??0))),
            'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1,
            'sort_order'=>max(0,(int)($d['sort_order']??0)),
        ];
        $db=db_connect();
        if($id) {
            if(!$db->table('arena_pass_plans')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Arena Pass plan not found.');
            $db->table('arena_pass_plans')->where('id',(int)$id)->update($row);
        } else {
            $db->table('arena_pass_plans')->insert($row);
            $id=(int)$db->insertID();
        }
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'arena_pass.plan.save','entity_type'=>'arena_pass_plan','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function updateDuration($id)
    {
        $admin=$this->admin();
        if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[];
        $db=db_connect();
        $duration=$db->table('arena_pass_plan_durations')->where('id',(int)$id)->get()->getRowArray();
        if(!$duration) return $this->failNotFound('Arena Pass duration not found.');
        $months=(int)($d['duration_months']??$d['months']??$duration['duration_months']);
        $price=(int)($d['price_paise']??round((float)($d['price']??($duration['price_paise']/100))*100));
        $discount=(float)($d['discount_percent']??$d['discountPercent']??$duration['discount_percent']??0);
        if(!in_array($months,[1,3,6,12],true) || $price<0 || $discount<0 || $discount>100) return $this->failValidationErrors('Enter a valid duration, price and discount.');
        $row=[
            'duration_months'=>$months,
            'price_paise'=>$price,
            'discount_percent'=>$discount,
            'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):(array_key_exists('isActive',$d)?(!empty($d['isActive'])?1:0):(int)$duration['is_active']),
            'sort_order'=>(int)($d['sort_order']??$d['sortOrder']??$duration['sort_order']??0),
            'badge_label'=>substr(trim((string)($d['badge_label']??$duration['badge_label']??'')),0,80),
            'duration_key'=>substr(trim((string)($d['duration_key']??$duration['duration_key']??'')),0,32),
        ];
        $db->table('arena_pass_plan_durations')->where('id',(int)$id)->update($row);
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'arena_pass.duration.update','entity_type'=>'arena_pass_plan_duration','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function saveDuration($planId)
    {
        $admin=$this->admin(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $months=(int)($d['duration_months']??0); $price=(int)($d['price_paise']??0);
        if(!in_array($months,[1,3,6,12],true) || $price<1) return $this->failValidationErrors('Duration must be 1-12 months and price must be positive.');
        $db=db_connect();
        $keys=[1=>'monthly',3=>'3_months',6=>'6_months',12=>'yearly'];
        $orders=[1=>1,3=>2,6=>3,12=>4];
        $db->query('INSERT INTO arena_pass_plan_durations (plan_id,duration_months,duration_key,price_paise,is_active,sort_order) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE duration_key=VALUES(duration_key),price_paise=VALUES(price_paise),is_active=VALUES(is_active),sort_order=VALUES(sort_order)',[(int)$planId,$months,$keys[$months],$price,empty($d['is_active'])?0:1,$orders[$months]]);
        return $this->respond(['success'=>true]);
    }
    public function saveMilestone()
    {
        $admin=$this->admin(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $months=(int)($d['milestone_months']??0); $type=trim((string)($d['reward_type']??'')); $amount=(int)($d['reward_amount']??0);
        if($months<1 || $months>120 || $type==='' || $amount<1) return $this->failValidationErrors('Milestone months, reward type and amount are required.');
        $db=db_connect(); $db->query('INSERT INTO arena_pass_milestone_rewards (milestone_months,reward_type,reward_amount,is_active) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE reward_amount=VALUES(reward_amount),is_active=VALUES(is_active)',[$months,$type,$amount,empty($d['is_active'])?0:1]);
        return $this->respond(['success'=>true]);
    }    public function subscribers()
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        $rows=db_connect()->table('arena_pass_subscriptions s')->select('s.*,p.username,u.email,plan.name AS plan_name')->join('player_profiles p','p.id=s.player_id')->join('users u','u.id=p.user_id')->join('arena_pass_plans plan','plan.id=s.plan_id')->orderBy('s.id','DESC')->limit(500)->get()->getResultArray();
        return $this->respond(['subscriptions'=>$rows]);
    }
    public function couponAudit()
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        $rows=db_connect()->table('pass_coupons c')->select('c.*,p.username,u.email')->join('player_profiles p','p.id=c.player_id')->join('users u','u.id=p.user_id')->orderBy('c.id','DESC')->limit(500)->get()->getResultArray();
        return $this->respond(['coupons'=>$rows]);
    }
    public function perks()
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        return $this->respond(['perks'=>db_connect()->table('arena_pass_perks')->orderBy('sort_order')->get()->getResultArray()]);
    }
    public function savePerk($planId)
    {
        $admin=$this->admin(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $key=trim((string)($d['perk_key']??''));
        if(strlen($title)<2 || strlen($key)<2) return $this->failValidationErrors('Perk title and key are required.');
        $row=['plan_id'=>(int)$planId?:null,'title'=>$title,'description'=>$d['description']??null,'perk_key'=>$key,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>empty($d['is_active'])?0:1];
        $db=db_connect();
        if(!empty($d['id'])) $db->table('arena_pass_perks')->where('id',(int)$d['id'])->update($row);
        else $db->table('arena_pass_perks')->insert($row);
        return $this->respond(['success'=>true,'id'=>(int)($d['id']??$db->insertID())]);
    }
    public function updatePerk($id)
    {
        $admin=$this->admin(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $key=trim((string)($d['perk_key']??''));
        if(strlen($title)<2 || strlen($key)<2) return $this->failValidationErrors('Perk title and key are required.');
        $planId=(int)($d['plan_id']??0);
        db_connect()->table('arena_pass_perks')->where('id',(int)$id)->update(['plan_id'=>$planId?:null,'title'=>$title,'description'=>$d['description']??null,'perk_key'=>$key,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>empty($d['is_active'])?0:1]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function deletePerk($id)
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        db_connect()->table('arena_pass_perks')->where('id',(int)$id)->delete();
        return $this->respond(['success'=>true]);
    }
    public function deals()
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        return $this->respond(['deals'=>db_connect()->table('arena_pass_partner_deals')->orderBy('id','DESC')->get()->getResultArray()]);
    }
    public function saveDeal($id=null)
    {
        $admin=$this->admin(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $partner=(int)($d['partner_id']??0); $title=trim((string)($d['title']??''));
        if(!$partner || strlen($title)<2 || !db_connect()->table('partners')->where('id',$partner)->countAllResults()) return $this->failValidationErrors('Choose a valid partner and enter a deal title.');
        $row=['partner_id'=>$partner,'title'=>$title,'description'=>substr((string)($d['description']??''),0,3000),'discount_percent'=>max(0,min(100,(float)($d['discount_percent']??0))),'code'=>substr(trim((string)($d['code']??'')),0,100),'starts_at'=>!empty($d['starts_at'])?date('Y-m-d H:i:s',strtotime((string)$d['starts_at'])):null,'ends_at'=>!empty($d['ends_at'])?date('Y-m-d H:i:s',strtotime((string)$d['ends_at'])):null,'is_active'=>empty($d['is_active'])?0:1];
        $db=db_connect(); if($id) $db->table('arena_pass_partner_deals')->where('id',(int)$id)->update($row); else { $db->table('arena_pass_partner_deals')->insert($row); $id=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function deleteDeal($id)
    {
        if(!$this->admin()) return $this->failForbidden('Administrator access required.');
        db_connect()->table('arena_pass_partner_deals')->where('id',(int)$id)->delete();
        return $this->respond(['success'=>true]);
    }


}
