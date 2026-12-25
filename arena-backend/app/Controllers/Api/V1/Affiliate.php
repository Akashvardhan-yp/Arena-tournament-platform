<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class Affiliate extends ResourceController
{
    protected $format='json';

    private function playerId(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $row=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($row['id']??0);
    }

    private function adminId(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','community')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }

    private function videoId(string $url): ?string
    {
        $host=strtolower((string)parse_url($url,PHP_URL_HOST));
        if(!in_array($host,['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtu.be'],true)) return null;
        $path=(string)parse_url($url,PHP_URL_PATH);
        $id='';
        if($host==='youtu.be' || $host==='www.youtu.be') $id=trim($path,'/');
        elseif(preg_match('~/(?:shorts|embed|live)/([A-Za-z0-9_-]{11})~',$path,$m)) $id=$m[1];
        else parse_str((string)parse_url($url,PHP_URL_QUERY),$query);
        if($id==='' && isset($query['v'])) $id=(string)$query['v'];
        return preg_match('/^[A-Za-z0-9_-]{11}$/',$id)?$id:null;
    }

    public function myVideos()
    {
        $pid=$this->playerId();
        return $this->respond(['videos'=>db_connect()->table('affiliate_videos')->where('player_id',$pid)->orderBy('created_at','DESC')->limit(100)->get()->getResultArray()]);
    }

    public function submit()
    {
        $pid=$this->playerId();
        if($pid<1) return $this->failNotFound('Player profile not found.');
        $d=$this->request->getJSON(true)??[];
        $url=trim((string)($d['url']??''));
        $id=$this->videoId($url);
        if(!$id) return $this->failValidationErrors('Submit a valid YouTube video URL.');
        $db=db_connect();
        $settings=$db->table('affiliate_settings')->where('id',1)->get()->getRowArray();
        if(!$settings || !(int)$settings['is_enabled']) return $this->fail('Affiliate video submissions are currently closed.',403);
        $count=$db->table('affiliate_videos')->where('player_id',$pid)->whereIn('status',['pending','approved'])->countAllResults();
        if($count>=5) return $this->fail('You have reached the limit of five pending or approved affiliate videos.',409);
        if($db->table('affiliate_videos')->where('player_id',$pid)->where('url',$url)->whereIn('status',['pending','approved'])->countAllResults()) return $this->fail('This video has already been submitted.',409);
        $db->table('affiliate_videos')->insert(['player_id'=>$pid,'url'=>$url,'platform'=>'youtube','status'=>$settings['approval_required']?'pending':'approved']);
        $videoId=(int)$db->insertID();
        return $this->respondCreated(['success'=>true,'id'=>$videoId,'status'=>$settings['approval_required']?'pending':'approved']);
    }

    public function adminVideos()
    {
        if(!$this->adminId()) return $this->failForbidden('Affiliate moderation permission required.');
        $d=$this->request->getGet(); $builder=db_connect()->table('affiliate_videos v')
            ->select('v.*,p.username,u.email')->join('player_profiles p','p.id=v.player_id')
            ->join('users u','u.id=p.user_id');
        if(!empty($d['status'])) $builder->where('v.status',$d['status']);
        return $this->respond(['videos'=>$builder->orderBy('v.created_at','DESC')->limit(500)->get()->getResultArray()]);
    }

    public function review($id)
    {
        $actor=$this->adminId();
        if(!$actor) return $this->failForbidden('Affiliate moderation permission required.');
        $d=$this->request->getJSON(true)??[]; $status=(string)($d['status']??'');
        if(!in_array($status,['approved','rejected','suspended'],true)) return $this->failValidationErrors('Choose approved, rejected or suspended.');
        $db=db_connect(); $video=$db->table('affiliate_videos')->where('id',(int)$id)->get()->getRowArray();
        if(!$video) return $this->failNotFound('Affiliate video not found.');
        $note=substr(trim((string)($d['review_note']??'')),0,2000);
        $db->table('affiliate_videos')->where('id',(int)$id)->update([
            'status'=>$status,'review_note'=>$note,'reviewed_by'=>$actor,'reviewed_at'=>date('Y-m-d H:i:s'),
        ]);
        $db->table('notifications')->insert([
            'player_id'=>(int)$video['player_id'],
            'title'=>$status==='approved'?'Affiliate video approved':'Affiliate video review updated',
            'message'=>$status==='approved'?'Your affiliate video has been approved.':('Your affiliate video status is now '.$status.'. '.$note),
            'type'=>$status==='approved'?'success':'warning',
        ]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'affiliate.video.'.$status,'entity_type'=>'affiliate_video','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'status'=>$status]);
    }

    public function settings()
    {
        if(!$this->adminId()) return $this->failForbidden('Affiliate settings permission required.');
        return $this->respond(['settings'=>db_connect()->table('affiliate_settings')->where('id',1)->get()->getRowArray(),'live_payouts_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
    }

    public function updateSettings()
    {
        $actor=$this->adminId();
        if(!$actor) return $this->failForbidden('Affiliate settings permission required.');
        $d=$this->request->getJSON(true)??[];
        $rate=max(0,(int)($d['rate_per_1000_views_paise']??0));
        $minimum=max(0,min(100000000,(int)($d['minimum_views']??500)));
        $maximum=max(0,(int)($d['maximum_payout_per_video_paise']??0));
        $bucket=(string)($d['payout_bucket']??'winnings');
        if(!in_array($bucket,['winnings','bonus'],true)) return $this->failValidationErrors('Payout bucket must be winnings or bonus.');
        // Enabling submission and approving videos is separate from live payout settlement.
        $row=[
            'is_enabled'=>!empty($d['is_enabled'])?1:0,
            'rate_per_1000_views_paise'=>$rate,
            'minimum_views'=>$minimum,
            'maximum_payout_per_video_paise'=>$maximum,
            'approval_required'=>array_key_exists('approval_required',$d)?(!empty($d['approval_required'])?1:0):1,
            'payout_bucket'=>$bucket,
        ];
        db_connect()->table('affiliate_settings')->where('id',1)->update($row);
        db_connect()->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'affiliate.settings.update','entity_type'=>'affiliate_settings','entity_id'=>1]);
        return $this->respond(['success'=>true,'settings'=>$row,'live_payouts_enabled'=>\App\Libraries\MoneyFeaturePolicy::isEnabled()]);
    }

    public function youtubeKeyStatus()
    {
        if(!$this->adminId()) return $this->failForbidden('Affiliate settings permission required.');
        return $this->respond(['configured'=>trim((string)getenv('YOUTUBE_DATA_API_KEY'))!=='','source'=>'server_environment']);
    }

    public function syncViews()
    {
        $actor=$this->adminId();
        if(!$actor) return $this->failForbidden('Affiliate moderation permission required.');
        $apiKey=trim((string)getenv('YOUTUBE_DATA_API_KEY'));
        if($apiKey==='') return $this->fail('Configure YOUTUBE_DATA_API_KEY on the backend host before syncing views.',503);
        if(!function_exists('curl_init')) return $this->fail('The backend PHP cURL extension is required for YouTube view syncing.',503);
        $db=db_connect();
        $settings=$db->table('affiliate_settings')->where('id',1)->get()->getRowArray();
        if(!$settings || !(int)$settings['is_enabled']) return $this->fail('Affiliate program is disabled.',403);
        $videos=$db->table('affiliate_videos')->where('status','approved')->orderBy('updated_at','ASC')->limit(50)->get()->getResultArray();
        $updated=0; $paid=0;
        foreach($videos as $video) {
            $videoId=$this->videoId((string)$video['url']);
            if(!$videoId) continue;
            $url='https://www.googleapis.com/youtube/v3/videos?part=statistics&id='.rawurlencode($videoId).'&key='.rawurlencode($apiKey);
            $ch=curl_init($url);
            curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>12,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_SSL_VERIFYPEER=>true]);
            $raw=curl_exec($ch); $http=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE); curl_close($ch);
            if(!is_string($raw) || $http!==200) continue;
            $payload=json_decode($raw,true);
            $views=(int)($payload['items'][0]['statistics']['viewCount']??-1);
            if($views<0) continue;

            $db->transBegin();
            try {
                $locked=$db->query('SELECT * FROM affiliate_videos WHERE id=? FOR UPDATE',[(int)$video['id']])->getRowArray();
                if(!$locked || $locked['status']!=='approved') { $db->transRollback(); continue; }
                $newPayout=(int)$locked['payout_paise'];
                $target=0;
                if($views>=(int)$settings['minimum_views']) {
                    $target=min((int)$settings['maximum_payout_per_video_paise'],(int)floor($views/1000)*(int)$settings['rate_per_1000_views_paise']);
                }
                $delta=0;
                if(\App\Libraries\MoneyFeaturePolicy::isEnabled() && $target>$newPayout) {
                    $delta=$target-$newPayout;
                    $player=$db->table('player_profiles')->where('id',(int)$locked['player_id'])->get()->getRowArray();
                    $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$player['user_id']])->getRowArray();
                    if(!$player || !$wallet || $wallet['status']!=='active') throw new \RuntimeException('Affiliate payout wallet unavailable');
                    $bucket=$settings['payout_bucket']==='bonus'?'bonus':'winnings';
                    $column=$bucket==='bonus'?'bonus_paise':'winnings_paise';
                    $newValue=(int)$wallet[$column]+$delta;
                    $newBalance=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise']+(int)$wallet['bonus_paise']+$delta;
                    $db->table('wallet_accounts')->where('id',$wallet['id'])->update([$column=>$newValue]);
                    $db->table('wallet_ledger')->insert([
                        'wallet_account_id'=>$wallet['id'],'user_id'=>(int)$player['user_id'],'entry_type'=>'affiliate_reward',
                        'amount_paise'=>$delta,'balance_after_paise'=>$newBalance,
                        'deposit_delta_paise'=>0,'winnings_delta_paise'=>$bucket==='winnings'?$delta:0,
                        'bonus_delta_paise'=>$bucket==='bonus'?$delta:0,'reference_type'=>'affiliate_video',
                        'reference_id'=>(int)$locked['id'],'idempotency_key'=>'affiliate:'.(int)$locked['id'].':'.$target,
                        'description'=>'Approved YouTube affiliate video view reward',
                    ]);
                    $newPayout=$target; $paid++;
                }
                $db->table('affiliate_videos')->where('id',(int)$locked['id'])->update([
                    'view_count'=>$views,'payout_paise'=>$newPayout,'updated_at'=>date('Y-m-d H:i:s'),
                ]);
                if($db->transStatus()===false) throw new \RuntimeException('Affiliate view sync transaction failed');
                $db->transCommit(); $updated++;
            } catch(\Throwable $e) {
                $db->transRollback(); log_message('error','Affiliate sync failed for video '.$video['id'].': '.$e->getMessage());
            }
        }
        $db->table('audit_logs')->insert([
            'actor_user_id'=>$actor,'action'=>'affiliate.views.sync','entity_type'=>'affiliate_video','entity_id'=>0,
            'metadata'=>json_encode(['updated'=>$updated,'paid_videos'=>$paid]),
        ]);
        return $this->respond(['success'=>true,'updated'=>$updated,'paid_videos'=>$paid,'live_payouts_enabled'=>getenv('ARENA_LIVE_MONEY_ENABLED')==='true']);
    }
}
