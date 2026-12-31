<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class PartnerProgram extends ResourceController
{
    protected $format='json';
    private function playerId(int $userId): int
    {
        $row=db_connect()->table('player_profiles')->select('id')->where('user_id',$userId)->get()->getRowArray();
        return (int)($row['id']??0);
    }
    public function terms()
    {
        $row=db_connect()->table('partner_program_terms')->where('is_active',1)->orderBy('version','DESC')->get()->getRowArray();
        if(!$row) return $this->respond(['terms'=>null]);
        return $this->respond(['terms'=>['id'=>(int)$row['version'],'version'=>(int)$row['version'],'content'=>$row['terms_text'],'terms_text'=>$row['terms_text'],'is_active'=>(bool)$row['is_active'],'created_at'=>$row['created_at']]]);
    }

    public function video($videoId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid=$this->playerId($uid); $db=db_connect();
        $video=$db->table('partner_program_videos v')
            ->select('v.*,p.username,p.avatar_url')
            ->join('player_profiles p','p.id=v.player_id')
            ->where('v.id',(int)$videoId)->where('v.status','published')
            ->groupStart()->where('v.expires_at',null)->orWhere('v.expires_at >',date('Y-m-d H:i:s'))->groupEnd()
            ->get()->getRowArray();
        if(!$video) return $this->failNotFound('Partner video not found.');
        $video['liked_by_me']=$db->table('partner_program_video_likes')->where('video_id',(int)$videoId)->where('player_id',$pid)->countAllResults()>0;
        return $this->respond(['video'=>$video]);
    }

    public function videoComments($videoId)
    {
        $d=$this->request->getGet(); $limit=min(100,max(1,(int)($d['limit']??50))); $offset=max(0,(int)($d['offset']??0));
        $db=db_connect();
        if(!$db->table('partner_program_videos')->where('id',(int)$videoId)->where('status','published')->countAllResults()) return $this->failNotFound('Partner video not found.');
        $comments=$db->table('partner_program_video_comments c')
            ->select('c.*,p.username,p.avatar_url')->join('player_profiles p','p.id=c.player_id')
            ->where('c.video_id',(int)$videoId)->orderBy('c.created_at','ASC')->limit($limit,$offset)->get()->getResultArray();
        return $this->respond(['comments'=>$comments]);
    }

    public function status()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $app=db_connect()->table('partner_program_applications')->where('player_id',$pid)->orderBy('id','DESC')->get()->getRowArray();
        $settings=db_connect()->table('partner_program')->where('id',1)->get()->getRowArray();
        return $this->respond(['application'=>$app,'program'=>$settings]);
    }
    public function apply()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        if(!$pid) return $this->failNotFound('Player profile not found.');
        $settings=db_connect()->table('partner_program')->where('id',1)->get()->getRowArray();
        if(!$settings || !(int)$settings['application_enabled']) return $this->fail('Partner applications are currently closed.',403);
        $d=$this->request->getJSON(true)??[]; $channel=trim((string)($d['channel_name']??'')); $pitch=trim((string)($d['pitch']??''));
        if(strlen($channel)<2 || strlen($channel)>180 || strlen($pitch)<20 || strlen($pitch)>5000) return $this->failValidationErrors('Provide a channel name and a pitch of at least 20 characters.');
        $terms=db_connect()->table('partner_program_terms')->where('is_active',1)->orderBy('version','DESC')->get()->getRowArray();
        if(!$terms) return $this->fail('Partner program terms have not been published yet.',503);
        $db=db_connect();
        $existing=$db->table('partner_program_applications')->where('player_id',$pid)->whereIn('status',['pending','approved'])->countAllResults();
        if($existing) return $this->fail('You already have a pending or approved application.',409);
        $links=$d['platform_links']??[];
        if(!is_array($links)) return $this->failValidationErrors('Platform links must be a list.');
        $db->table('partner_program_applications')->insert(['player_id'=>$pid,'channel_name'=>$channel,'platform_links'=>json_encode(array_slice($links,0,10)),'audience_size'=>substr((string)($d['audience_size']??''),0,80),'pitch'=>$pitch,'status'=>'pending','terms_version_accepted'=>$terms['version']]);
        return $this->respondCreated(['id'=>(int)$db->insertID(),'status'=>'pending']);
    }
    public function myVideos()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $profile=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failNotFound('Player profile not found.');
        $rows=db_connect()->table('partner_program_videos')->where('player_id',(int)$profile['id'])
            ->orderBy('created_at','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['videos'=>$rows]);
    }

    public function videos()
    {
        $rows=db_connect()->table('partner_program_videos v')->select('v.id,v.title,v.description,v.video_url,v.thumbnail_url,v.duration_seconds,v.view_count,v.like_count,v.comment_count,v.created_at,p.username,p.avatar_url')->join('player_profiles p','p.id=v.player_id')->where('v.status','published')->groupStart()->where('v.expires_at',null)->orWhere('v.expires_at >',date('Y-m-d H:i:s'))->groupEnd()->orderBy('v.created_at','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['videos'=>$rows]);
    }
    public function uploadEligibility()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=strtolower($this->request->getHeaderLine('X-Arena-Authenticated-Role'));
        $db=db_connect();
        $profile=$db->table('player_profiles')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failNotFound('Player profile not found.');
        $settings=$db->table('partner_program')->where('id',1)->get()->getRowArray();
        $isAdmin=$role==='admin';
        $approved=$db->table('partner_program_applications')->where('player_id',(int)$profile['id'])
            ->where('status','approved')->countAllResults()>0;
        $recent=$db->table('partner_program_videos')->selectMax('created_at','last_uploaded_at')
            ->where('player_id',(int)$profile['id'])->where('uploaded_by_role','creator')->get()->getRowArray();
        $last=$recent['last_uploaded_at']??null;
        $next=$last?date('Y-m-d H:i:s',strtotime($last)+172800):null;
        $canUpload=(bool)$isAdmin || ((bool)$approved && (!$last || strtotime($last)<=time()-172800));
        return $this->respond([
            'is_admin'=>$isAdmin,'is_program_partner'=>$approved,'last_uploaded_at'=>$last,
            'next_upload_at'=>$isAdmin?null:$next,
            'can_upload_now'=>$canUpload && (bool)($settings['video_upload_enabled']??false),
        ]);
    }

    public function uploadVideo()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        if(!$pid) return $this->failNotFound('Player profile not found.');
        $role=strtolower($this->request->getHeaderLine('X-Arena-Authenticated-Role'));
        $isAdmin=$role==='admin';
        $db=db_connect(); $program=$db->table('partner_program')->where('id',1)->get()->getRowArray();
        if(!$program || !(int)$program['video_upload_enabled']) return $this->fail('Video uploads are currently disabled.',403);
        if(!$isAdmin) {
            $approved=$db->table('partner_program_applications')->where('player_id',$pid)->where('status','approved')->countAllResults()>0;
            if(!$approved) return $this->failForbidden('Only admin-approved active partner creators can upload videos.');
            $recent=$db->table('partner_program_videos')->where('player_id',$pid)->where('uploaded_by_role','creator')->where('created_at >=',date('Y-m-d H:i:s',time()-172800))->countAllResults();
            if($recent>0) return $this->fail('Creator uploads are limited to one every 2 days.',429);
        }
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $url=trim((string)($d['video_url']??''));
        if(strlen($title)<3 || strlen($title)>180 || !filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://')) return $this->failValidationErrors('Provide a title and secure HTTPS video URL.');
        $thumb=trim((string)($d['thumbnail_url']??''));
        if($thumb!=='' && (!filter_var($thumb,FILTER_VALIDATE_URL) || !str_starts_with($thumb,'https://'))) return $this->failValidationErrors('Thumbnail URL must use HTTPS.');
        $expiresAt=$isAdmin?null:date('Y-m-d H:i:s',time()+28*86400);
        $db->table('partner_program_videos')->insert(['player_id'=>$pid,'title'=>$title,'description'=>substr((string)($d['description']??''),0,5000),'video_url'=>$url,'thumbnail_url'=>$thumb?:null,'duration_seconds'=>max(0,(int)($d['duration_seconds']??0)),'uploaded_by_role'=>$isAdmin?'admin':'creator','expires_at'=>$expiresAt,'status'=>'pending']);
        return $this->respondCreated(['id'=>(int)$db->insertID(),'status'=>'pending','expires_at'=>$expiresAt,'message'=>'Video submitted for admin review.']);
    }
    public function like($videoId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $db=db_connect();
        $video=$db->table('partner_program_videos')->where('id',(int)$videoId)->where('status','published')->get()->getRowArray();
        if(!$video) return $this->failNotFound('Video not found.');
        $exists=$db->table('partner_program_video_likes')->where('video_id',(int)$videoId)->where('player_id',$pid)->countAllResults()>0;
        if($exists) { $db->table('partner_program_video_likes')->where('video_id',(int)$videoId)->where('player_id',$pid)->delete(); $db->table('partner_program_videos')->where('id',(int)$videoId)->set('like_count','GREATEST(like_count-1,0)',false)->update(); return $this->respond(['liked'=>false]); }
        $db->table('partner_program_video_likes')->insert(['video_id'=>(int)$videoId,'player_id'=>$pid]);
        $db->table('partner_program_videos')->where('id',(int)$videoId)->set('like_count','like_count+1',false)->update();
        return $this->respond(['liked'=>true]);
    }
    public function comment($videoId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[]; $comment=trim((string)($d['comment']??''));
        if(strlen($comment)<1 || strlen($comment)>2000) return $this->failValidationErrors('Comment must be 1-2000 characters.');
        $db=db_connect(); $video=$db->table('partner_program_videos')->where('id',(int)$videoId)->where('status','published')->get()->getRowArray();
        if(!$video) return $this->failNotFound('Video not found.');
        $db->table('partner_program_video_comments')->insert(['video_id'=>(int)$videoId,'player_id'=>$pid,'comment'=>$comment]);
        $db->table('partner_program_videos')->where('id',(int)$videoId)->set('comment_count','comment_count+1',false)->update();
        return $this->respondCreated(['success'=>true]);
    }
    public function view($videoId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $db=db_connect();
        if(!$db->table('partner_program_videos')->where('id',(int)$videoId)->where('status','published')->countAllResults()) return $this->failNotFound('Video not found.');
        $exists=$db->table('partner_program_video_views')->where('video_id',(int)$videoId)->where('player_id',$pid)->countAllResults()>0;
        if(!$exists) {
            $db->table('partner_program_video_views')->insert(['video_id'=>(int)$videoId,'player_id'=>$pid]);
            $db->table('partner_program_videos')->where('id',(int)$videoId)->set('view_count','view_count+1',false)->update();
        }
        return $this->respond(['success'=>true]);
    }
}
