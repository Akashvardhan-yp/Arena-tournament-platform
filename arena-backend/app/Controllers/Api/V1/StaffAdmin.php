<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class StaffAdmin extends ResourceController
{
    protected $format='json';
    private const ALLOWED=['dashboard','game','tournament','tournament_schedule','users','wallet_approvals','community','website_management','support','partner_program','video_hub'];
    private function adminId(): int
    {
        return $this->request->getHeaderLine('X-Arena-Authenticated-Role')==='admin'?(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'):0;
    }
    public function index()
    {
        if(!$this->adminId()) return $this->failForbidden('Administrator access required.');
        $rows=db_connect()->table('staff_members s')->select('s.user_id,s.status,s.created_at,u.email,p.username')->join('users u','u.id=s.user_id')->join('player_profiles p','p.user_id=u.id','left')->orderBy('s.id','DESC')->get()->getResultArray();
        foreach($rows as &$row) $row['permissions']=db_connect()->table('staff_permissions')->select('permission_key')->where('staff_user_id',$row['user_id'])->get()->getResultArray();
        return $this->respond(['staff'=>$rows]);
    }
    public function create()
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $email=strtolower(trim((string)($d['email']??'')));
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Enter a valid staff account email.');
        $db=db_connect(); $user=$db->table('users')->where('email',$email)->get()->getRowArray();
        if(!$user) return $this->failNotFound('Create the staff member account before granting staff access.');
        if((int)$user['id']===$admin) return $this->failValidationErrors('The owner account cannot be added as staff.');
        $permissions=array_values(array_unique(array_intersect(self::ALLOWED,(array)($d['permissions']??[]))));
        $db->transBegin();
        $db->table('users')->where('id',$user['id'])->update(['role'=>'staff']);
        $db->table('staff_members')->replace(['user_id'=>$user['id'],'status'=>'active','invited_by'=>$admin]);
        $db->table('staff_permissions')->where('staff_user_id',$user['id'])->delete();
        foreach($permissions as $permission) $db->table('staff_permissions')->insert(['staff_user_id'=>$user['id'],'permission_key'=>$permission,'granted_by'=>$admin]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'staff.create_or_update','entity_type'=>'staff_member','entity_id'=>$user['id'],'metadata'=>json_encode(['permissions'=>$permissions])]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not save staff member.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'user_id'=>(int)$user['id'],'permissions'=>$permissions]);
    }
    public function updatePermissions($userId)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $db=db_connect(); $staff=$db->table('staff_members')->where('user_id',(int)$userId)->get()->getRowArray();
        if(!$staff) return $this->failNotFound('Staff member not found.');
        $d=$this->request->getJSON(true)??[]; $permissions=array_values(array_unique(array_intersect(self::ALLOWED,(array)($d['permissions']??[]))));
        $db->transBegin();
        $db->table('staff_permissions')->where('staff_user_id',(int)$userId)->delete();
        foreach($permissions as $permission) $db->table('staff_permissions')->insert(['staff_user_id'=>(int)$userId,'permission_key'=>$permission,'granted_by'=>$admin]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'staff.permissions.update','entity_type'=>'staff_member','entity_id'=>(int)$userId,'metadata'=>json_encode(['permissions'=>$permissions])]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not update staff permissions.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'permissions'=>$permissions]);
    }
    public function setStatus($userId)
    {
        $admin=$this->adminId(); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $status=($d['status']??'')==='suspended'?'suspended':'active';
        $db=db_connect(); $staff=$db->table('staff_members')->where('user_id',(int)$userId)->get()->getRowArray();
        if(!$staff) return $this->failNotFound('Staff member not found.');
        $db->table('staff_members')->where('user_id',(int)$userId)->update(['status'=>$status]);
        if($status==='suspended') $db->table('api_tokens')->where('user_id',(int)$userId)->delete();
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'staff.status.'.$status,'entity_type'=>'staff_member','entity_id'=>(int)$userId]);
        return $this->respond(['success'=>true,'status'=>$status]);
    }
}
