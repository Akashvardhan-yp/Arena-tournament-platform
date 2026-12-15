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
        $db->table('partner_program_applications')->where('id',(int)$id)->update(['status'=>$status,'reviewed_by'=>$actor,'review_note'=>substr((string)($d['review_note']??''),0,3000),'reviewed_at'=>date('Y-m-d H:i:s')]);
        $db->table('partner_program_status_events')->insert(['application_id'=>(int)$id,'from_status'=>$app['status'],'to_status'=>$status,'actor_user_id'=>$actor,'note'=>substr((string)($d['review_note']??''),0,3000)]);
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
        $d=$this->request->getJSON(true)??[]; $version=(int)($d['version']??0); $terms=trim((string)($d['terms_text']??''));
        if($version<1 || strlen($terms)<100) return $this->failValidationErrors('Provide a version and complete partner program terms.');
        $db=db_connect(); $db->transBegin();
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
