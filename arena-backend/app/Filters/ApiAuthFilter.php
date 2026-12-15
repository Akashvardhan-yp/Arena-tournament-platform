<?php
namespace App\Filters;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class ApiAuthFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $header = $request->getHeaderLine('Authorization');
        if (!preg_match('/^Bearer\s+([A-Fa-f0-9]{64})$/', $header, $matches)) return service('response')->setStatusCode(401)->setJSON(['error'=>'unauthorized']);
        $hash = hash('sha256', $matches[1]);
        $db = db_connect();
        $row = $db->table('api_tokens')->select('api_tokens.user_id,users.role,users.status')->join('users','users.id=api_tokens.user_id')->where('api_tokens.token_hash',$hash)->where('api_tokens.expires_at >',date('Y-m-d H:i:s'))->get()->getRowArray();
        if (!$row || $row['status'] !== 'active') return service('response')->setStatusCode(401)->setJSON(['error'=>'invalid_or_expired_token']);
        $db->table('api_tokens')->where('token_hash',$hash)->update(['last_used_at'=>date('Y-m-d H:i:s')]);
        $request->setHeader('X-Arena-Authenticated-User',(string)$row['user_id']);
        $request->setHeader('X-Arena-Authenticated-Role',(string)$row['role']);
    }
    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null): void {}
}
