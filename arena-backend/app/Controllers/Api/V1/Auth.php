<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class Auth extends ResourceController
{
    protected $format='json';

    private function issueSession(array $user, ?array $profile=null)
    {
        $db=db_connect();
        $permissions=[];
        if(($user['role']??'')==='staff' && $db->table('staff_members')->where('user_id',$user['id'])->where('status','active')->countAllResults()>0) $permissions=array_column($db->table('staff_permissions')->select('permission_key')->where('staff_user_id',$user['id'])->get()->getResultArray(),'permission_key');
        $plain=bin2hex(random_bytes(32));
        $days=max(1,min(3650,(int)(getenv('ARENA_SESSION_DAYS')?:365)));
        $seconds=$days*86400;
        $db->table('api_tokens')->insert(['user_id'=>$user['id'],'token_hash'=>hash('sha256',$plain),'expires_at'=>date('Y-m-d H:i:s',time()+$seconds)]);
        $db->table('users')->where('id',$user['id'])->update(['last_login_at'=>date('Y-m-d H:i:s')]);
        return $this->respond([
            'token'=>$plain,'token_type'=>'Bearer','expires_in'=>$seconds,
            'user'=>['id'=>(int)$user['id'],'email'=>$user['email'],'role'=>$user['role'],'roles'=>[$user['role']],'staff_permissions'=>$permissions,'username'=>$profile['username']??null,'email_verified'=>(bool)$user['email_verified_at'],'status'=>$user['status'],'created_at'=>$user['created_at']??null],
        ]);
    }

    private function sendVerification(int $userId,string $email): bool
    {
        $token=bin2hex(random_bytes(32));
        $db=db_connect();
        $db->table('email_verification_tokens')->where('user_id',$userId)->where('consumed_at',null)->delete();
        $db->table('email_verification_tokens')->insert(['user_id'=>$userId,'token_hash'=>hash('sha256',$token),'expires_at'=>date('Y-m-d H:i:s',time()+86400)]);
        $base=rtrim((string)(getenv('ARENA_API_BASE_URL')?:'https://api.arenaleague.in'),'/');
        $link=$base.'/api/v1/auth/verify-email?token='.urlencode($token);
        $from=(string)(getenv('ARENA_EMAIL_FROM')?:'noreply@arenaleague.in');
        try {
            $mailer=service('email');
            $mailer->clear(true);
            $mailer->setFrom($from,'Arena League');
            $mailer->setTo($email);
            $mailer->setSubject('Verify your Arena League account');
            $mailer->setMessage('<p>Welcome to Arena League.</p><p>Verify your email using this secure link (valid for 24 hours):</p><p><a href="'.esc($link).'">Verify email</a></p><p>If you did not create this account, ignore this message.</p>');
            $sent=$mailer->send(false);
            if(!$sent) log_message('error','Arena League verification email could not be sent; check SMTP configuration.');
            $mailer->clear(true);
            return $sent;
        } catch(\Throwable $e) {
            log_message('error','Arena League verification email service unavailable: '.$e->getMessage());
            return false;
        }
    }

    private function referralCode(): string
    {
        $db=db_connect();
        do { $code='AL'.strtoupper(bin2hex(random_bytes(4))); } while($db->table('player_profiles')->where('referral_code',$code)->countAllResults()>0);
        return $code;
    }

    private function ownerRole(string $email): string
    {
        $owner=strtolower(trim((string)getenv('ARENA_OWNER_EMAIL')));
        $hasAdmin=db_connect()->table('users')->where('role','admin')->countAllResults()>0;
        return ($owner!=='' && hash_equals($owner,$email) && !$hasAdmin)?'admin':'player';
    }

    /**
     * Apply a cache-backed token bucket to sensitive authentication actions.
     * The key hashes the IP and identity so raw emails/IPs are not stored in cache keys.
     */
    private function consumeAuthLimit(string $scope, string $identity, int $capacity, int $seconds): bool
    {
        $ip = $this->request->getIPAddress();
        $key = 'arena-auth:' . hash('sha256', $scope . '|' . $ip . '|' . strtolower(trim($identity)));
        return service('throttler')->check($key, $capacity, $seconds) === false;
    }

    private function authRateLimitResponse()
    {
        $retryAfter = max(1, (int) service('throttler')->getTokenTime());
        return $this->response
            ->setStatusCode(429)
            ->setHeader('Retry-After', (string) $retryAfter)
            ->setJSON([
                'error' => 'too_many_attempts',
                'message' => 'Too many attempts. Please wait before trying again.',
                'retry_after_seconds' => $retryAfter,
            ]);
    }

    public function register()
    {
        $data=$this->request->getJSON(true)??[];
        $email=strtolower(trim((string)($data['email']??'')));
        $password=(string)($data['password']??'');
        $username=trim((string)($data['username']??''));
        if ($this->consumeAuthLimit('register-ip', '', 10, 3600)) return $this->authRateLimitResponse();
        if(!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($password)<10 || strlen($password)>200 || !preg_match('/^[A-Za-z0-9_]{3,40}$/',$username)) return $this->failValidationErrors('Provide a valid email, a 10+ character password, and a 3-40 character username.');
        $db=db_connect();
        if($db->table('users')->where('email',$email)->countAllResults()>0) return $this->fail('An account with this email already exists.',409);
        if($db->table('player_profiles')->where('username',$username)->countAllResults()>0) return $this->fail('That username is already taken.',409);
        $referrer=null;
        $requestedReferralCode=strtoupper(trim((string)($data['referral_code']??'')));
        if($requestedReferralCode!=='') {
            $referrer=$db->table('player_profiles')->where('referral_code',$requestedReferralCode)->get()->getRowArray();
            if(!$referrer) return $this->failValidationErrors('Referral code is invalid.');
        }
        $role=$this->ownerRole($email);
        $db->transBegin();
        try {
            $db->table('users')->insert(['email'=>$email,'password_hash'=>password_hash($password,PASSWORD_DEFAULT),'role'=>$role,'status'=>'active']);
            $userId=(int)$db->insertID();
            $db->table('player_profiles')->insert(['user_id'=>$userId,'username'=>$username,'referral_code'=>$this->referralCode()]);
            $profileId=(int)$db->insertID();
            if($referrer) {
                $db->table('referrals')->insert(['referrer_player_id'=>$referrer['id'],'referred_player_id'=>$profileId,'referral_code'=>$referrer['referral_code'],'status'=>'pending']);
                $db->table('player_profiles')->where('id',$referrer['id'])->set('referral_count','referral_count+1',false)->update();
            }
            $db->table('wallet_accounts')->insert(['user_id'=>$userId,'deposit_paise'=>0,'winnings_paise'=>0,'bonus_paise'=>0]);
            if($db->transStatus()===false) throw new \RuntimeException('Account creation transaction failed');
            $db->transCommit();
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Account registration failed: '.$e->getMessage());
            return $this->failServerError('Could not create account.');
        }
        $sent=$this->sendVerification($userId,$email);
        return $this->respondCreated(['user'=>['id'=>$userId,'email'=>$email,'username'=>$username,'role'=>$role],'verification_required'=>true,'verification_email_sent'=>$sent,'message'=>'Account created. Verify your email before using wallet and paid tournament features.']);
    }

    public function login()
    {
        $data=$this->request->getJSON(true)??[];
        $email=strtolower(trim((string)($data['email']??'')));
        $password=(string)($data['password']??'');
        if ($this->consumeAuthLimit('login-ip', '', 100, 3600)) return $this->authRateLimitResponse();
        $db=db_connect();
        $user=$db->table('users')->where('email',$email)->get()->getRowArray();
        if(!$user || $user['status']!=='active' || !password_verify($password,$user['password_hash'])) {
            if ($this->consumeAuthLimit('login-email', $email, 6, 900)) return $this->authRateLimitResponse();
            return $this->failUnauthorized('Email or password is incorrect.');
        }
        $emailBucket = 'arena-auth:' . hash('sha256', 'login-email|' . $this->request->getIPAddress() . '|' . strtolower(trim($email)));
        service('throttler')->remove($emailBucket);
        $profile=$db->table('player_profiles')->where('user_id',$user['id'])->get()->getRowArray();
        return $this->issueSession($user,$profile);
    }

    public function google()
    {
        $data=$this->request->getJSON(true)??[];
        $idToken=trim((string)($data['id_token']??''));
        if ($this->consumeAuthLimit('google-ip', '', 30, 3600)) return $this->authRateLimitResponse();
        $clientId=trim((string)getenv('GOOGLE_WEB_CLIENT_ID'));
        if($idToken==='' || $clientId==='') return $this->fail('Google sign-in is not configured on the server.',503);
        try {
            $client=new \Google\Client(['client_id'=>$clientId]);
            $payload=$client->verifyIdToken($idToken);
            if(!$payload || empty($payload['sub']) || empty($payload['email']) || !($payload['email_verified']??false)) return $this->failUnauthorized('Google identity token is invalid or email is not verified.');
            $email=strtolower(trim((string)$payload['email']));
            $sub=(string)$payload['sub'];
            $db=db_connect();
            $user=$db->table('users')->groupStart()->where('google_sub',$sub)->orWhere('email',$email)->groupEnd()->get()->getRowArray();
            if($user && !empty($user['google_sub']) && !hash_equals((string)$user['google_sub'],$sub)) return $this->fail('This email is already linked to a different Google identity.',409);
            if(!$user) {
                $role=$this->ownerRole($email);
                $base=preg_replace('/[^A-Za-z0-9_]/','_',explode('@',$email)[0]);
                $base=trim(substr((string)$base,0,30),'_');
                if(strlen($base)<3) $base='player';
                $username=$base;
                if($db->table('player_profiles')->where('username',$username)->countAllResults()>0) $username=substr($base,0,24).'_'.strtolower(bin2hex(random_bytes(3)));
                $db->transBegin();
                $db->table('users')->insert(['email'=>$email,'password_hash'=>password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),'google_sub'=>$sub,'role'=>$role,'status'=>'active','email_verified_at'=>date('Y-m-d H:i:s')]);
                $uid=(int)$db->insertID();
                $db->table('player_profiles')->insert(['user_id'=>$uid,'username'=>$username,'referral_code'=>$this->referralCode()]);
                $db->table('wallet_accounts')->insert(['user_id'=>$uid,'deposit_paise'=>0,'winnings_paise'=>0,'bonus_paise'=>0]);
                if($db->transStatus()===false) throw new \RuntimeException('Google account creation failed');
                $db->transCommit();
                $user=$db->table('users')->where('id',$uid)->get()->getRowArray();
            } else {
                $db->table('users')->where('id',$user['id'])->update(['google_sub'=>$sub,'email_verified_at'=>$user['email_verified_at']?:date('Y-m-d H:i:s')]);
                $user=$db->table('users')->where('id',$user['id'])->get()->getRowArray();
            }
            if($user['status']!=='active') return $this->failForbidden('This account is suspended.');
            $profile=$db->table('player_profiles')->where('user_id',$user['id'])->get()->getRowArray();
            return $this->issueSession($user,$profile);
        } catch(\Throwable $e) {
            log_message('error','Google sign-in verification failed: '.$e->getMessage());
            return $this->failUnauthorized('Could not verify Google sign-in.');
        }
    }

    public function verifyEmail()
    {
        $token=trim((string)($this->request->getGet('token')??(($this->request->getJSON(true)??[])['token']??'')));
        if(!preg_match('/^[a-fA-F0-9]{64}$/',$token)) return $this->failValidationErrors('Invalid verification token.');
        $db=db_connect(); $hash=hash('sha256',$token);
        $row=$db->table('email_verification_tokens')->where('token_hash',$hash)->where('consumed_at',null)->where('expires_at >',date('Y-m-d H:i:s'))->get()->getRowArray();
        if(!$row) return $this->fail('Verification link is invalid or expired.',400);
        $db->transBegin();
        $user=$db->query('SELECT id,email FROM users WHERE id=? FOR UPDATE',[(int)$row['user_id']])->getRowArray();
        if(!$user) { $db->transRollback(); return $this->failNotFound('Account not found.'); }
        $db->table('users')->where('id',$row['user_id'])->update(['email_verified_at'=>date('Y-m-d H:i:s')]);
        $owner=strtolower(trim((string)getenv('ARENA_OWNER_EMAIL')));
        $hasAdmin=$db->table('users')->where('role','admin')->countAllResults()>0;
        $ownerPromoted=($owner!=='' && hash_equals($owner,strtolower($user['email'])) && !$hasAdmin);
        if($ownerPromoted) $db->table('users')->where('id',$row['user_id'])->update(['role'=>'admin']);
        $db->table('email_verification_tokens')->where('id',$row['id'])->update(['consumed_at'=>date('Y-m-d H:i:s')]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not verify email.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'role'=>$ownerPromoted?'admin':'player','message'=>'Email verified. You can now use eligible wallet features.']);
    }

    public function resendVerification()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        if ($this->consumeAuthLimit('verification-resend', (string)$uid, 3, 3600)) return $this->authRateLimitResponse();
        $db=db_connect(); $user=$db->table('users')->where('id',$uid)->get()->getRowArray();
        if(!$user) return $this->failNotFound();
        if($user['email_verified_at']) return $this->respond(['success'=>true,'message'=>'Email is already verified.']);
        $sent=$this->sendVerification($uid,$user['email']);
        return $this->respond(['success'=>true,'email_sent'=>$sent,'message'=>'If email delivery is configured, a new verification link has been sent.']);
    }

    public function forgotPassword()
    {
        $email=strtolower(trim((string)(($this->request->getJSON(true)??[])['email']??'')));
        if ($this->consumeAuthLimit('password-reset-ip', '', 20, 3600) || $this->consumeAuthLimit('password-reset-email', $email, 3, 3600)) return $this->authRateLimitResponse();
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)) return $this->respond(['success'=>true,'message'=>'If the account exists, a password reset email will be sent.']);
        $db=db_connect(); $user=$db->table('users')->where('email',$email)->get()->getRowArray();
        if($user) {
            $token=bin2hex(random_bytes(32));
            $db->table('password_reset_tokens')->where('user_id',$user['id'])->where('consumed_at',null)->delete();
            $db->table('password_reset_tokens')->insert(['user_id'=>$user['id'],'token_hash'=>hash('sha256',$token),'expires_at'=>date('Y-m-d H:i:s',time()+3600)]);
            $base=rtrim((string)(getenv('ARENA_WEB_BASE_URL')?:'https://arenaleague.in'),'/');
            try {
                $mailer=service('email'); $mailer->clear(true);
                $mailer->setFrom((string)(getenv('ARENA_EMAIL_FROM')?:'noreply@arenaleague.in'),'Arena League');
                $mailer->setTo($email); $mailer->setSubject('Reset your Arena League password');
                $mailer->setMessage('<p>Reset your password using this link (valid for one hour):</p><p><a href="'.esc($base.'/reset-password?token='.urlencode($token)).'">Reset password</a></p>');
                if(!$mailer->send(false)) log_message('error','Arena League password reset email could not be sent.');
                $mailer->clear(true);
            } catch(\Throwable $e) { log_message('error','Password reset email service unavailable: '.$e->getMessage()); }
        }
        return $this->respond(['success'=>true,'message'=>'If the account exists, a password reset email will be sent.']);
    }

    public function resetPassword()
    {
        $d=$this->request->getJSON(true)??[]; $token=trim((string)($d['token']??'')); $password=(string)($d['password']??'');
        if ($this->consumeAuthLimit('password-reset-complete-ip', '', 10, 3600)) return $this->authRateLimitResponse();
        if(!preg_match('/^[a-fA-F0-9]{64}$/',$token) || strlen($password)<10 || strlen($password)>200) return $this->failValidationErrors('Provide a valid reset token and a 10+ character password.');
        $db=db_connect(); $row=$db->table('password_reset_tokens')->where('token_hash',hash('sha256',$token))->where('consumed_at',null)->where('expires_at >',date('Y-m-d H:i:s'))->get()->getRowArray();
        if(!$row) return $this->fail('Password reset token is invalid or expired.',400);
        $db->transBegin();
        $db->table('users')->where('id',$row['user_id'])->update(['password_hash'=>password_hash($password,PASSWORD_DEFAULT)]);
        $db->table('password_reset_tokens')->where('id',$row['id'])->update(['consumed_at'=>date('Y-m-d H:i:s')]);
        $db->table('api_tokens')->where('user_id',$row['user_id'])->delete();
        $db->transCommit();
        return $this->respond(['success'=>true,'message'=>'Password updated. Sign in again on your devices.']);
    }

    public function logout()
    {
        $userId=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        preg_match('/^Bearer\s+([A-Fa-f0-9]{64})$/',$this->request->getHeaderLine('Authorization'),$m);
        if($userId>0 && isset($m[1])) db_connect()->table('api_tokens')->where('user_id',$userId)->where('token_hash',hash('sha256',$m[1]))->delete();
        return $this->respond(['message'=>'Signed out.']);
    }

    public function me()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $row=db_connect()->table('users u')->select('u.id,u.email,u.role,u.status,u.email_verified_at,p.username,p.avatar_url')->join('player_profiles p','p.user_id=u.id','left')->where('u.id',$uid)->get()->getRowArray();
        if(!$row) return $this->failNotFound();
        $row['email_verified']=(bool)$row['email_verified_at'];
        $row['roles']=[$row['role']];
        $row['staff_permissions']=[];
        if($row['role']==='staff' && db_connect()->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0) $row['staff_permissions']=array_column(db_connect()->table('staff_permissions')->select('permission_key')->where('staff_user_id',$uid)->get()->getResultArray(),'permission_key');
        return $this->respond(['user'=>$row]);
    }
}
