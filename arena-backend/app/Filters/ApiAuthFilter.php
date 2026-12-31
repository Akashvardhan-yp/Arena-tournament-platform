<?php
namespace App\Filters;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class ApiAuthFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $header=$request->getHeaderLine('Authorization');
        if(!preg_match('/^Bearer\s+([A-Fa-f0-9]{64})$/',$header,$matches)) return service('response')->setStatusCode(401)->setJSON(['error'=>'unauthorized']);
        $hash=hash('sha256',$matches[1]); $db=db_connect();
        $row=$db->table('api_tokens')->select('api_tokens.user_id,users.role,users.status,users.email_verified_at')->join('users','users.id=api_tokens.user_id')->where('api_tokens.token_hash',$hash)->where('api_tokens.expires_at >',date('Y-m-d H:i:s'))->get()->getRowArray();
        if(!$row || $row['status']!=='active') return service('response')->setStatusCode(401)->setJSON(['error'=>'invalid_or_expired_token']);
        // Activity timestamps are for operational visibility, not per-request accounting.
        // Throttle writes to avoid turning every API call into an additional database write.
        $db->query('UPDATE api_tokens SET last_used_at=NOW() WHERE token_hash=? AND (last_used_at IS NULL OR last_used_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE))',[$hash]);
        $request->setHeader('X-Arena-Authenticated-User',(string)$row['user_id']);
        $request->setHeader('X-Arena-Authenticated-Role',(string)$row['role']);
        $request->setHeader('X-Arena-Email-Verified',$row['email_verified_at']?'true':'false');

        // A permission argument marks a privileged route. Admins may access it;
        // staff must have an active staff record and the exact named grant. Regular
        // authenticated routes intentionally remain available to staff accounts too.
        $permission=(string)($arguments[0]??'');
        $path='/'.ltrim($request->getUri()->getPath(),'/');
        $isAdminRoute=str_starts_with($path,'/api/v1/admin/');
        if($permission!=='') {
            if($row['role']==='admin') return;
            if($row['role']!=='staff') return service('response')->setStatusCode(403)->setJSON(['error'=>'permission_denied','permission'=>$permission]);
            $active=$db->table('staff_members')->where('user_id',(int)$row['user_id'])->where('status','active')->countAllResults()>0;
            $granted=$db->table('staff_permissions')->where('staff_user_id',(int)$row['user_id'])->where('permission_key',$permission)->countAllResults()>0;
            if(!$active || !$granted) return service('response')->setStatusCode(403)->setJSON(['error'=>'missing_staff_permission','permission'=>$permission]);
            return;
        }
        // Unclassified /admin routes are owner-only. This prevents a signed-in
        // player or staff member from reaching admin APIs that lack a grant label.
        if($isAdminRoute && $row['role']!=='admin') {
            return service('response')->setStatusCode(403)->setJSON(['error'=>'admin_role_required']);
        }
    }
    public function after(RequestInterface $request,ResponseInterface $response,$arguments=null):void {}
}
