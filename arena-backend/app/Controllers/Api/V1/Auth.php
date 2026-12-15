<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Auth extends ResourceController
{
    protected $format = 'json';

    public function register()
    {
        $data = $this->request->getJSON(true) ?? [];
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $password = (string)($data['password'] ?? '');
        $username = trim((string)($data['username'] ?? ''));
        if (!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($password)<10 || strlen($password)>200 || !preg_match('/^[A-Za-z0-9_]{3,40}$/',$username)) return $this->failValidationErrors('Provide a valid email, a 10+ character password, and a 3-40 character username.');
        $db = db_connect();
        if ($db->table('users')->where('email',$email)->countAllResults()>0) return $this->fail('An account with this email already exists.',409);
        $ownerEmail=strtolower(trim((string)getenv('ARENA_OWNER_EMAIL')));
        $hasAdmin=$db->table('users')->where('role','admin')->countAllResults()>0;
        $role=($ownerEmail!=='' && hash_equals($ownerEmail,$email) && !$hasAdmin)?'admin':'player';
        $db->transBegin();
        $db->table('users')->insert(['email'=>$email,'password_hash'=>password_hash($password,PASSWORD_DEFAULT),'role'=>$role,'status'=>'active']);
        $userId = (int)$db->insertID();
        $db->table('player_profiles')->insert(['user_id'=>$userId,'username'=>$username]);
        $db->table('wallet_accounts')->insert(['user_id'=>$userId,'deposit_paise'=>0,'winnings_paise'=>0,'bonus_paise'=>0]);
        if ($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Account creation failed.'); }
        $db->transCommit();
        return $this->respondCreated(['user'=>['id'=>$userId,'email'=>$email,'username'=>$username,'role'=>$role],'message'=>'Account created. Sign in to continue.']);
    }

    public function login()
    {
        $data = $this->request->getJSON(true) ?? [];
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $password = (string)($data['password'] ?? '');
        $db = db_connect();
        $user = $db->table('users')->where('email',$email)->get()->getRowArray();
        if (!$user || $user['status']!=='active' || !password_verify($password,$user['password_hash'])) return $this->failUnauthorized('Email or password is incorrect.');
        $plain = bin2hex(random_bytes(32));
        $db->table('api_tokens')->insert(['user_id'=>$user['id'],'token_hash'=>hash('sha256',$plain),'expires_at'=>date('Y-m-d H:i:s',time()+365*24*60*60)]);
        $db->table('users')->where('id',$user['id'])->update(['last_login_at'=>date('Y-m-d H:i:s')]);
        $profile = $db->table('player_profiles')->where('user_id',$user['id'])->get()->getRowArray();
        return $this->respond(['token'=>$plain,'token_type'=>'Bearer','expires_in'=>31536000,'user'=>['id'=>(int)$user['id'],'email'=>$user['email'],'role'=>$user['role'],'username'=>$profile['username']??null]]);
    }

    public function logout()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        preg_match('/^Bearer\s+([A-Fa-f0-9]{64})$/',$this->request->getHeaderLine('Authorization'),$m);
        if($uid>0 && isset($m[1])) db_connect()->table('api_tokens')->where('user_id',$uid)->where('token_hash',hash('sha256',$m[1]))->delete();
        return $this->respond(['message'=>'Signed out.']);
    }

    public function me()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $row=db_connect()->table('users u')->select('u.id,u.email,u.role,u.status,p.username,p.avatar_url')->join('player_profiles p','p.user_id=u.id','left')->where('u.id',$uid)->get()->getRowArray();
        return $row ? $this->respond(['user'=>$row]) : $this->failNotFound();
    }
}
