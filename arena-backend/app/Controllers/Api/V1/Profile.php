<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Profile extends ResourceController
{
    protected $format='json';
    private function actor(): int { return (int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); }
    private function profile(int $uid): ?array
    {
        return db_connect()->table('player_profiles p')->select('p.*,u.email AS user_email,u.status AS account_status,u.role,g.name AS favorite_game_name')
            ->join('users u','u.id=p.user_id')->join('games g','g.id=p.favorite_game_id','left')->where('p.user_id',$uid)->get()->getRowArray();
    }
    public function me()
    {
        $row=$this->profile($this->actor());
        if(!$row) return $this->failNotFound('Player profile not found.');
        return $this->respond(['profile'=>$row]);
    }
    public function update($id = null)
    {
        $uid=$this->actor(); $d=$this->request->getJSON(true)??[]; $db=db_connect();
        $profile=$db->table('player_profiles')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failNotFound('Player profile not found.');
        $row=[];
        if(array_key_exists('username',$d)) {
            $name=trim((string)$d['username']);
            if(!preg_match('/^[A-Za-z0-9_]{3,40}$/',$name)) return $this->failValidationErrors('Username must be 3-40 letters, numbers or underscores.');
            if($db->table('player_profiles')->where('username',$name)->where('id !=',(int)$profile['id'])->countAllResults()) return $this->fail('Username is already taken.',409);
            $row['username']=$name;
        }
        if(array_key_exists('bio',$d)) $row['bio']=substr(trim((string)$d['bio']),0,500);
        if(array_key_exists('birthday',$d)) {
            $birthday=trim((string)$d['birthday']);
            if($birthday==='') $row['birthday']=null;
            else {
                if(!preg_match('/^\\d{4}-\\d{2}-\\d{2}$/',$birthday)) return $this->failValidationErrors('Birthday must use YYYY-MM-DD format.');
                [$year,$month,$day]=array_map('intval',explode('-',$birthday));
                if(!checkdate($month,$day,$year) || $birthday>date('Y-m-d')) return $this->failValidationErrors('Birthday must be a valid date that is not in the future.');
                $row['birthday']=$birthday;
            }
        }
        if(array_key_exists('avatar_url',$d)) {
            $url=trim((string)$d['avatar_url']);
            if($url!=='' && (!filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://'))) return $this->failValidationErrors('Avatar URL must use HTTPS.');
            $row['avatar_url']=$url?:null;
        }
        if(array_key_exists('favorite_game_id',$d)) {
            $game=(int)$d['favorite_game_id'];
            if($game && !$db->table('games')->where('id',$game)->where('is_active',1)->countAllResults()) return $this->failValidationErrors('Favorite game is not active.');
            $row['favorite_game_id']=$game?:null;
        }
        if(!$row) return $this->failValidationErrors('No profile fields supplied.');
        $db->table('player_profiles')->where('id',$profile['id'])->update($row);
        return $this->respond(['success'=>true,'profile'=>$this->profile($uid)]);
    }
    public function referralInfo()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $profile=db_connect()->table('player_profiles')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failNotFound('Player profile not found.');
        $rows=db_connect()->table('referrals')->where('referrer_player_id',$profile['id'])->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['referral_code'=>$profile['referral_code'],'referral_count'=>(int)$profile['referral_count'],'successful_referrals'=>(int)$profile['referral_count'],'referral_earnings_paise'=>(int)$profile['referral_earnings_paise'],'referrals'=>$rows]);
    }

    public function referralLeaderboard()
    {
        $rows=db_connect()->table('player_profiles p')->select('p.username,p.avatar_url,p.referral_count,p.referral_earnings_paise')->where('p.referral_count >',0)->orderBy('p.referral_count','DESC')->orderBy('p.referral_earnings_paise','DESC')->limit(100)->get()->getResultArray();
        foreach($rows as $i=>&$row) $row['rank']=$i+1;
        return $this->respond(['players'=>$rows]);
    }

    public function leaderboard()
    {
        $rows=db_connect()->table('player_profiles p')->select('p.id,p.username,p.avatar_url,p.total_wins,p.total_matches,p.points,p.referral_count')->orderBy('p.points','DESC')->orderBy('p.total_wins','DESC')->limit(100)->get()->getResultArray();
        foreach($rows as $i=>&$row) $row['rank']=$i+1;
        return $this->respond(['players'=>$rows]);
    }

    public function prizeLeaderboard()
    {
        $scope=strtolower(trim((string)($this->request->getGet('scope')??'all-time')));
        if(!in_array($scope,['all-time','today','members'],true)) return $this->failValidationErrors('Unknown leaderboard scope.');
        $ledgerFilter="w.entry_type='prize'";
        if($scope==='today') $ledgerFilter.=" AND w.created_at >= CURDATE() AND w.created_at < CURDATE() + INTERVAL 1 DAY";
        $membershipFilter=$scope==='members' ? " AND EXISTS (SELECT 1 FROM arena_pass_subscriptions s WHERE s.player_id=p.id AND s.status='active' AND s.current_period_end>NOW())" : "";
        $sql="SELECT p.id,p.username,p.avatar_url,p.total_wins,p.total_matches,g.name AS favorite_game_name,
                     COALESCE(SUM(w.amount_paise),0) AS winnings_paise,
                     ROUND(COALESCE(SUM(w.amount_paise),0)/100,2) AS winnings
              FROM player_profiles p
              JOIN users u ON u.id=p.user_id AND u.status='active'
              LEFT JOIN games g ON g.id=p.favorite_game_id
              LEFT JOIN wallet_ledger w ON w.user_id=u.id AND {$ledgerFilter}
              WHERE 1=1 {$membershipFilter}
              GROUP BY p.id,p.username,p.avatar_url,p.total_wins,p.total_matches,g.name
              ORDER BY winnings_paise DESC,p.total_wins DESC,p.username ASC LIMIT 100";
        $rows=db_connect()->query($sql)->getResultArray();
        foreach($rows as $i=>&$row) $row['rank']=$i+1;
        return $this->respond(['players'=>$rows,'scope'=>$scope]);
    }

    public function leaderboardUnlockStatus()
    {
        $uid=$this->actor();
        $row=db_connect()->query(
            "SELECT total_matches,created_at,TIMESTAMPDIFF(DAY,created_at,NOW()) AS account_age_days,
                (total_matches>=5 AND created_at<=DATE_SUB(NOW(),INTERVAL 7 DAY)) AS unlocked
             FROM player_profiles WHERE user_id=?",
            [$uid]
        )->getRowArray();
        if(!$row) return $this->failNotFound('Player profile not found.');
        $row['unlocked']=(bool)$row['unlocked']; $row['matches_required']=5; $row['account_age_days_required']=7;
        return $this->respond(['status'=>$row]);
    }

    public function myPrizeRank()
    {
        $uid=$this->actor();
        $sql="SELECT ranked.`rank` FROM (
                SELECT p.user_id,RANK() OVER (ORDER BY COALESCE(SUM(w.amount_paise),0) DESC,p.total_wins DESC) AS `rank`
                FROM player_profiles p
                JOIN users u ON u.id=p.user_id AND u.status='active'
                LEFT JOIN wallet_ledger w ON w.user_id=u.id AND w.entry_type='prize'
                GROUP BY p.user_id,p.total_wins
              ) ranked WHERE ranked.user_id=?";
        $row=db_connect()->query($sql,[$uid])->getRowArray();
        return $this->respond(['rank'=>$row?(int)$row['rank']:null]);
    }

}
