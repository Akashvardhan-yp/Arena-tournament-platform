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

        $limit=max(1,min(100,(int)($this->request->getGet('limit')?:15)));
        $offset=max(0,min(1000000,(int)($this->request->getGet('offset')??0)));
        $search=trim((string)($this->request->getGet('search')??''));
        if(strlen($search)>80) $search=substr($search,0,80);

        $db=db_connect();
        $countBuilder=$db->table('users u')->join('player_profiles p','p.user_id=u.id','left');
        if($search!=='') {
            $countBuilder->groupStart()
                ->like('p.username',$search,'after')
                ->orLike('u.email',$search,'after')
                ->groupEnd();
        }
        $totalCount=(int)$countBuilder->countAllResults();

        $builder=$db->table('users u')
            ->select('u.id AS id,u.id AS user_id,u.email AS user_email,u.role,u.status,u.email_verified_at,u.created_at,p.id AS player_id,p.username,p.avatar_url,p.total_wins,p.total_matches,p.points,p.referral_code,w.deposit_paise,w.winnings_paise,w.bonus_paise,w.balance_paise')
            ->join('player_profiles p','p.user_id=u.id','left')
            ->join('wallet_accounts w','w.user_id=u.id','left');
        if($search!=='') {
            $builder->groupStart()
                ->like('p.username',$search,'after')
                ->orLike('u.email',$search,'after')
                ->groupEnd();
        }
        $rows=$builder->orderBy('u.created_at','DESC')->orderBy('u.id','DESC')
            ->limit($limit,$offset)->get()->getResultArray();
        foreach($rows as &$row) $row['total_count']=$totalCount;
        unset($row);

        return $this->respond([
            'players'=>$rows,
            'total_count'=>$totalCount,
            'limit'=>$limit,
            'offset'=>$offset,
        ]);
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
    public function search()
    {
        $actor=$this->actor();
        if(!$actor) return $this->failForbidden('User management permission required.');
        $q=trim((string)$this->request->getGet('q'));
        if(strlen($q)<2) return $this->respond(['players'=>[]]);
        $rows=db_connect()->table('users u')->select('u.id AS user_id,u.email,p.id AS player_id,p.username')
            ->join('player_profiles p','p.user_id=u.id')
            ->groupStart()->like('p.username',$q)->orLike('u.email',$q)->groupEnd()
            ->where('u.status','active')->orderBy('p.username')->limit(15)->get()->getResultArray();
        return $this->respond(['players'=>$rows]);
    }

    public function grantBonus($userId)
    {
        $actor=$this->request->getHeaderLine('X-Arena-Authenticated-Role')==='admin'
            ? (int)$this->request->getHeaderLine('X-Arena-Authenticated-User') : 0;
        if(!$actor) return $this->failForbidden('Only the owner administrator can grant wallet bonuses.');
        if(!\\App\\Libraries\\MoneyFeaturePolicy::isEnabled()) return $this->fail('Bonus wallet credits are disabled until legal eligibility and merchant approval are confirmed.',403);
        $d=$this->request->getJSON(true)??[];
        $amount=(int)($d['amount_paise']??round((float)($d['amount']??0)*100));
        $note=trim((string)($d['note']??''));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if($amount<1 || $amount>100000000 || strlen($note)<3 || strlen($note)>500 || strlen($key)<8 || strlen($key)>100) {
            return $this->failValidationErrors('Enter a valid bonus amount, note and Idempotency-Key.');
        }
        $db=db_connect(); $db->transBegin();
        try {
            $existing=$db->table('wallet_ledger')->where('idempotency_key','bonus-grant:'.$key)->get()->getRowArray();
            if($existing) { $db->transCommit(); return $this->respond(['success'=>true,'already_processed'=>true,'ledger_id'=>(int)$existing['id']]); }
            $user=$db->table('users')->where('id',(int)$userId)->where('status','active')->get()->getRowArray();
            if(!$user || $user['role']==='admin') { $db->transRollback(); return $this->failNotFound('Active player account not found.'); }
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$userId])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Player wallet is unavailable.',409); }
            $newBonus=(int)$wallet['bonus_paise']+$amount;
            $balance=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise']+$newBonus;
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['bonus_paise'=>$newBonus]);
            $db->table('wallet_ledger')->insert([
                'wallet_account_id'=>$wallet['id'],'user_id'=>(int)$userId,'entry_type'=>'admin_adjustment',
                'amount_paise'=>$amount,'balance_after_paise'=>$balance,'deposit_delta_paise'=>0,
                'winnings_delta_paise'=>0,'bonus_delta_paise'=>$amount,'reference_type'=>'admin_bonus',
                'reference_id'=>$actor,'idempotency_key'=>'bonus-grant:'.$key,'description'=>substr('Admin bonus: '.$note,0,255),
            ]);
            $profile=$db->table('player_profiles')->select('id')->where('user_id',(int)$userId)->get()->getRowArray();
            if($profile) $db->table('notifications')->insert(['player_id'=>$profile['id'],'title'=>'Arena bonus added','message'=>'An administrator added a wallet bonus of ₹'.number_format($amount/100,2).'.','type'=>'success']);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'wallet.bonus.grant','entity_type'=>'user','entity_id'=>(int)$userId,'metadata'=>json_encode(['amount_paise'=>$amount,'note'=>$note])]);
            if($db->transStatus()===false) throw new \RuntimeException('Bonus credit transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'amount_paise'=>$amount,'balance_after_paise'=>$balance]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Admin bonus grant failed: '.$e->getMessage());
            return $this->failServerError('Could not grant wallet bonus.');
        }
    }


}
