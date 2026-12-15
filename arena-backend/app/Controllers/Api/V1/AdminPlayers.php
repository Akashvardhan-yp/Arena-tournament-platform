<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;
class AdminPlayers extends ResourceController
{
    protected $format='json';
    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','users')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function index()
    {
        if(!$this->actor()) return $this->failForbidden('User management permission required.');
        $rows=db_connect()->table('users u')->select('u.id AS user_id,u.email,u.role,u.status,u.email_verified_at,u.created_at,p.id AS player_id,p.username,p.avatar_url,p.total_wins,p.total_matches,p.points,p.referral_code,w.deposit_paise,w.winnings_paise,w.bonus_paise,w.balance_paise')
            ->join('player_profiles p','p.user_id=u.id','left')->join('wallet_accounts w','w.user_id=u.id','left')->orderBy('u.created_at','DESC')->limit(1000)->get()->getResultArray();
        return $this->respond(['players'=>$rows]);
    }
    public function updateStatus($userId)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('User management permission required.');
        $d=$this->request->getJSON(true)??[]; $status=(string)($d['status']??'');
        if(!in_array($status,['active','suspended'],true)) return $this->failValidationErrors('Status must be active or suspended.');
        $db=db_connect(); $user=$db->table('users')->where('id',(int)$userId)->get()->getRowArray();
        if(!$user) return $this->failNotFound('Player account not found.');
        if($user['role']==='admin') return $this->failForbidden('The owner administrator cannot be suspended from this endpoint.');
        $db->table('users')->where('id',(int)$userId)->update(['status'=>$status]);
        if($status==='suspended') $db->table('api_tokens')->where('user_id',(int)$userId)->delete();
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'player.status.'.$status,'entity_type'=>'user','entity_id'=>(int)$userId]);
        return $this->respond(['success'=>true,'status'=>$status]);
    }
    public function wallet($userId)
    {
        if(!$this->actor()) return $this->failForbidden('User management permission required.');
        $db=db_connect(); $wallet=$db->table('wallet_accounts')->where('user_id',(int)$userId)->get()->getRowArray();
        if(!$wallet) return $this->failNotFound('Wallet not found.');
        $ledger=$db->table('wallet_ledger')->where('user_id',(int)$userId)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['wallet'=>$wallet,'transactions'=>$ledger]);
    }
}
