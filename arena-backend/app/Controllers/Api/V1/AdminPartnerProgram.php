<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class AdminPartnerProgram extends ResourceController
{
    protected $format='json';
    private function actor(string $permission): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key',$permission)->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function partners()
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $rows=db_connect()->table('partners')->orderBy('sort_order')->orderBy('id')->get()->getResultArray();
        return $this->respond(['partners'=>$rows]);
    }

    public function savePartner($id=null)
    {
        $actor=$this->actor('partner_program');
        if(!$actor) return $this->failForbidden('Partner program permission required.');
        $d=$this->request->getJSON(true)??[];
        $name=trim((string)($d['name']??''));
        $website=trim((string)($d['website_url']??$d['websiteUrl']??''));
        $logo=trim((string)($d['logo_url']??$d['logoUrl']??''));
        if(strlen($name)<2 || strlen($name)>180) return $this->failValidationErrors('Partner name must be 2-180 characters.');
        foreach(['website'=>$website,'logo'=>$logo] as $label=>$url) {
            if($url!=='' && (!filter_var($url,FILTER_VALIDATE_URL)||!str_starts_with($url,'https://'))) return $this->failValidationErrors(ucfirst($label).' URL must use HTTPS.');
        }
        $active=array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):(array_key_exists('isActive',$d)?(!empty($d['isActive'])?1:0):1);
        $row=[
            'name'=>$name,'description'=>substr((string)($d['description']??''),0,5000),
            'website_url'=>$website?:null,'logo_url'=>$logo?:null,
            'sort_order'=>(int)($d['sort_order']??$d['sortOrder']??0),
            'is_active'=>$active,'status'=>$active?'active':'inactive',
        ];
        $db=db_connect();
        if($id) {
            if(!$db->table('partners')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Partner not found.');
            $db->table('partners')->where('id',(int)$id)->update($row);
        } else {
            $db->table('partners')->insert($row);
            $id=(int)$db->insertID();
        }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'partner.save','entity_type'=>'partner','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function deletePartner($id=null)
    {
        $actor=$this->actor('partner_program');
        if(!$actor) return $this->failForbidden('Partner program permission required.');
        $db=db_connect();
        if(!$db->table('partners')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Partner not found.');
        $db->table('partners')->where('id',(int)$id)->update(['is_active'=>0,'status'=>'inactive']);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'partner.archive','entity_type'=>'partner','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'archived'=>true]);
    }

    public function setPartnerActive($id)
    {
        $actor=$this->actor('partner_program');
        if(!$actor) return $this->failForbidden('Partner program permission required.');
        $active=!empty(($this->request->getJSON(true)??[])['is_active']??($this->request->getJSON(true)??[])['isActive']??false)?1:0;
        db_connect()->table('partners')->where('id',(int)$id)->update(['is_active'=>$active,'status'=>$active?'active':'inactive']);
        return $this->respond(['success'=>true,'is_active'=>(bool)$active]);
    }

    public function memberEvents($playerId)
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $application=db_connect()->table('partner_program_applications')->select('id')
            ->where('player_id',(int)$playerId)->orderBy('id','DESC')->get()->getRowArray();
        if(!$application) return $this->respond(['events'=>[]]);
        return $this->respond(['events'=>db_connect()->table('partner_program_status_events')
            ->where('application_id',(int)$application['id'])->orderBy('created_at','DESC')->get()->getResultArray()]);
    }

    public function members()
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $rows=db_connect()->table('partner_program_applications a')
            ->select('a.id AS application_id,a.player_id,a.channel_name,a.status AS application_status,a.created_at,a.reviewed_at,p.username,p.partner_status,p.is_program_partner,u.email')
            ->join('player_profiles p','p.id=a.player_id')->join('users u','u.id=p.user_id')
            ->whereIn('a.status',['approved','suspended'])->orderBy('a.updated_at','DESC')->limit(500)->get()->getResultArray();
        return $this->respond(['members'=>$rows]);
    }

    public function setMemberStatus($playerId)
    {
        $actor=$this->actor('partner_program');
        if(!$actor) return $this->failForbidden('Partner program permission required.');
        $d=$this->request->getJSON(true)??[];
        $status=(string)($d['status']??'');
        $reason=substr(trim((string)($d['reason']??'')),0,2000);
        if(!in_array($status,['active','suspended'],true)) return $this->failValidationErrors('Status must be active or suspended.');
        $db=db_connect(); $db->transBegin();
        try {
            $profile=$db->query('SELECT * FROM player_profiles WHERE id=? FOR UPDATE',[(int)$playerId])->getRowArray();
            if(!$profile) { $db->transRollback(); return $this->failNotFound('Partner player not found.'); }
            $application=$db->query(
                "SELECT * FROM partner_program_applications WHERE player_id=? AND status IN ('approved','suspended') ORDER BY id DESC LIMIT 1 FOR UPDATE",
                [(int)$playerId]
            )->getRowArray();
            if(!$application) { $db->transRollback(); return $this->fail('No approved partner application found for this player.',409); }
            $toStatus=$status==='active'?'approved':'suspended';
            $fromStatus=(string)$application['status'];
            $db->table('partner_program_applications')->where('id',(int)$application['id'])->update([
                'status'=>$toStatus,'reviewed_by'=>$actor,'review_note'=>$reason,'reviewed_at'=>date('Y-m-d H:i:s'),
            ]);
            $db->table('player_profiles')->where('id',(int)$playerId)->update([
                'partner_status'=>$status,'is_program_partner'=>$status==='active'?1:0,
            ]);
            $db->table('partner_program_status_events')->insert([
                'application_id'=>(int)$application['id'],'from_status'=>$fromStatus,'to_status'=>$toStatus,
                'actor_user_id'=>$actor,'note'=>$reason,
            ]);
            $db->table('notifications')->insert([
                'player_id'=>(int)$playerId,'title'=>$status==='active'?'Partner access restored':'Partner access suspended',
                'message'=>$status==='active'?'Your Arena League partner access has been restored.':('Your partner access has been suspended. '.$reason),
                'type'=>$status==='active'?'success':'warning',
            ]);
            $db->table('audit_logs')->insert([
                'actor_user_id'=>$actor,'action'=>'partner.member.'.$status,'entity_type'=>'player_profile',
                'entity_id'=>(int)$playerId,'metadata'=>json_encode(['application_id'=>(int)$application['id'],'reason'=>$reason]),
            ]);
            if($db->transStatus()===false) throw new \RuntimeException('Partner status update transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>$status]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Partner member status update failed: '.$e->getMessage());
            return $this->failServerError('Could not update partner status.');
        }
    }

    public function terms()
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $rows=db_connect()->table('partner_program_terms')->orderBy('version','DESC')->get()->getResultArray();
        foreach($rows as &$row) { $row['id']=(int)$row['version']; $row['content']=$row['terms_text']; }
        return $this->respond(['terms'=>$rows]);
    }

    public function applications()
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $rows=db_connect()->table('partner_program_applications a')->select('a.*,p.username,u.email')->join('player_profiles p','p.id=a.player_id')->join('users u','u.id=p.user_id')->orderBy('a.created_at','DESC')->limit(200)->get()->getResultArray();
        return $this->respond(['applications'=>$rows]);
    }
    public function reviewApplication($id)
    {
        $actor=$this->actor('partner_program'); if(!$actor) return $this->failForbidden('Partner program permission required.');
        $d=$this->request->getJSON(true)??[]; $status=(string)($d['status']??'');
        if(!in_array($status,['approved','rejected','suspended'],true)) return $this->failValidationErrors('Status must be approved, rejected or suspended.');
        $db=db_connect(); $db->transBegin();
        $app=$db->query('SELECT * FROM partner_program_applications WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
        if(!$app) { $db->transRollback(); return $this->failNotFound('Partner application not found.'); }
        $note=substr((string)($d['review_note']??''),0,3000);
        $db->table('partner_program_applications')->where('id',(int)$id)->update(['status'=>$status,'reviewed_by'=>$actor,'review_note'=>$note,'reviewed_at'=>date('Y-m-d H:i:s')]);
        $db->table('player_profiles')->where('id',(int)$app['player_id'])->update([
            'partner_status'=>$status==='approved'?'active':($status==='suspended'?'suspended':'none'),
            'is_program_partner'=>$status==='approved'?1:0,
        ]);
        $db->table('partner_program_status_events')->insert(['application_id'=>(int)$id,'from_status'=>$app['status'],'to_status'=>$status,'actor_user_id'=>$actor,'note'=>$note]);
        $db->table('notifications')->insert([
            'player_id'=>(int)$app['player_id'],
            'title'=>$status==='approved'?'Partner application approved':'Partner application reviewed',
            'message'=>$status==='approved'?'Your Arena League partner application has been approved.':('Your partner application status is '.$status.'. '.$note),
            'type'=>$status==='approved'?'success':'warning',
        ]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not review partner application.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'status'=>$status]);
    }
    public function videos()
    {
        if(!$this->actor('video_hub')) return $this->failForbidden('Video hub permission required.');
        $rows=db_connect()->table('partner_program_videos v')->select('v.*,p.username')->join('player_profiles p','p.id=v.player_id')->orderBy('v.created_at','DESC')->limit(200)->get()->getResultArray();
        return $this->respond(['videos'=>$rows]);
    }
    public function removeVideo($id)
    {
        $actor=$this->actor('video_hub');
        if(!$actor) return $this->failForbidden('Video hub permission required.');
        $d=$this->request->getJSON(true)??[];
        $reason=substr(trim((string)($d['reason']??'')),0,2000);
        $db=db_connect();
        $video=$db->table('partner_program_videos')->where('id',(int)$id)->get()->getRowArray();
        if(!$video) return $this->failNotFound('Partner video not found.');
        if($video['status']==='removed') return $this->respond(['success'=>true,'status'=>'removed','already_removed'=>true]);
        $db->table('partner_program_videos')->where('id',(int)$id)->update([
            'status'=>'removed',
            'removed_by'=>$actor,
            'removed_reason'=>$reason,
            'removed_at'=>date('Y-m-d H:i:s'),
        ]);
        $db->table('audit_logs')->insert([
            'actor_user_id'=>$actor,'action'=>'partner_video.remove','entity_type'=>'partner_program_video',
            'entity_id'=>(int)$id,'metadata'=>json_encode(['reason'=>$reason]),
        ]);
        $db->table('notifications')->insert([
            'player_id'=>(int)$video['player_id'],'title'=>'Partner video removed',
            'message'=>'Your partner video was removed from the video hub. '.$reason,'type'=>'warning',
        ]);
        return $this->respond(['success'=>true,'status'=>'removed']);
    }

    public function reviewVideo($id)
    {
        $actor=$this->actor('video_hub'); if(!$actor) return $this->failForbidden('Video hub permission required.');
        $d=$this->request->getJSON(true)??[]; $status=(string)($d['status']??'');
        if(!in_array($status,['published','rejected','removed'],true)) return $this->failValidationErrors('Status must be published, rejected or removed.');
        $db=db_connect(); $db->table('partner_program_videos')->where('id',(int)$id)->update(['status'=>$status]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'partner.video.'.$status,'entity_type'=>'partner_video','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'status'=>$status]);
    }
    public function saveTerms()
    {
        if(!$this->actor('partner_program')) return $this->failForbidden('Partner program permission required.');
        $d=$this->request->getJSON(true)??[]; $terms=trim((string)($d['terms_text']??$d['content']??''));
        if(strlen($terms)<100 || strlen($terms)>50000) return $this->failValidationErrors('Provide complete partner program terms (100-50000 characters).');
        $db=db_connect(); $db->transBegin();
        $latest=$db->query('SELECT version FROM partner_program_terms ORDER BY version DESC LIMIT 1 FOR UPDATE')->getRowArray(); $version=(int)($latest['version']??0)+1;
        $db->table('partner_program_terms')->where('is_active',1)->update(['is_active'=>0]);
        $db->table('partner_program_terms')->insert(['version'=>$version,'terms_text'=>$terms,'is_active'=>1]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not publish terms.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'version'=>$version]);
    }
    public function updateSettings()
    {
        $actor=$this->actor('partner_program'); if(!$actor) return $this->failForbidden('Partner program permission required.');
        $d=$this->request->getJSON(true)??[]; $row=[];
        foreach(['title','description'] as $field) if(array_key_exists($field,$d)) $row[$field]=$d[$field];
        foreach(['application_enabled','video_upload_enabled'] as $field) if(array_key_exists($field,$d)) $row[$field]=!empty($d[$field])?1:0;
        if(!$row) return $this->failValidationErrors('No settings supplied.');
        db_connect()->table('partner_program')->where('id',1)->update($row);
        return $this->respond(['success'=>true]);
    }
}
