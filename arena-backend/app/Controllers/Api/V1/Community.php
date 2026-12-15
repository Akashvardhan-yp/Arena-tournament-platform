<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Community extends ResourceController
{
    protected $format='json';
    private function playerId(int $uid): int
    {
        $row=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($row['id']??0);
    }
    public function posts()
    {
        $rows=db_connect()->table('community_posts c')->select('c.id,c.author_name,c.title,c.body,c.image_url,c.is_pinned,c.created_at,p.username,p.avatar_url')
            ->join('player_profiles p','p.id=c.player_id','left')->where('c.status','published')->orderBy('c.is_pinned','DESC')->orderBy('c.created_at','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['posts'=>$rows]);
    }
    public function createPost()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $body=trim((string)($d['body']??'')); $image=trim((string)($d['image_url']??''));
        if(strlen($title)<3 || strlen($title)>255 || strlen($body)<1 || strlen($body)>10000) return $this->failValidationErrors('Post title and body are required.');
        if($image!=='' && (!filter_var($image,FILTER_VALIDATE_URL) || !str_starts_with($image,'https://'))) return $this->failValidationErrors('Image URL must use HTTPS.');
        $profile=db_connect()->table('player_profiles')->where('id',$pid)->get()->getRowArray();
        db_connect()->table('community_posts')->insert(['player_id'=>$pid,'author_name'=>$profile['username']??'Player','title'=>$title,'body'=>$body,'image_url'=>$image?:null,'status'=>'published']);
        return $this->respondCreated(['id'=>(int)db_connect()->insertID(),'status'=>'published']);
    }
    public function polls()
    {
        $db=db_connect(); $polls=$db->table('polls')->where('status','active')->orderBy('created_at','DESC')->limit(50)->get()->getResultArray();
        foreach($polls as &$poll) {
            $poll['options']=$db->table('poll_options o')->select('o.id,o.option_text,o.sort_order,COUNT(v.id) AS votes')->join('poll_votes v','v.option_id=o.id','left')->where('o.poll_id',$poll['id'])->groupBy('o.id')->orderBy('o.sort_order')->get()->getResultArray();
        }
        return $this->respond(['polls'=>$polls]);
    }
    public function vote($pollId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $option=(int)(($this->request->getJSON(true)??[])['option_id']??0); $db=db_connect();
        $poll=$db->table('polls')->where('id',(int)$pollId)->where('status','active')->get()->getRowArray();
        if(!$poll) return $this->failNotFound('Poll is not active.');
        if(!$db->table('poll_options')->where('id',$option)->where('poll_id',(int)$pollId)->countAllResults()) return $this->failValidationErrors('Selected option does not belong to this poll.');
        if($db->table('poll_votes')->where('poll_id',(int)$pollId)->where('player_id',$pid)->countAllResults()) return $this->fail('You have already voted in this poll.',409);
        $db->table('poll_votes')->insert(['poll_id'=>(int)$pollId,'option_id'=>$option,'player_id'=>$pid]);
        return $this->respond(['success'=>true]);
    }
    public function giveaways()
    {
        $rows=db_connect()->table('giveaways')->where('status','active')->where('ends_at >',date('Y-m-d H:i:s'))->orderBy('ends_at')->get()->getResultArray();
        return $this->respond(['giveaways'=>$rows]);
    }
    public function enterGiveaway($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $db=db_connect();
        $g=$db->table('giveaways')->where('id',(int)$id)->where('status','active')->where('ends_at >',date('Y-m-d H:i:s'))->get()->getRowArray();
        if(!$g) return $this->fail('Giveaway is closed.',409);
        if($db->table('giveaway_entries')->where('giveaway_id',(int)$id)->where('player_id',$pid)->countAllResults()) return $this->respond(['success'=>true,'already_entered'=>true]);
        $db->table('giveaway_entries')->insert(['giveaway_id'=>(int)$id,'player_id'=>$pid]);
        return $this->respondCreated(['success'=>true]);
    }
    public function notifications()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $rows=db_connect()->table('notifications')->where('player_id',$pid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['notifications'=>$rows]);
    }
    public function markNotificationRead($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        db_connect()->table('notifications')->where('id',(int)$id)->where('player_id',$pid)->update(['is_read'=>1]);
        return $this->respond(['success'=>true]);
    }
    public function supportMessages()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $db=db_connect();
        $conversation=$db->table('support_conversations')->where('player_id',$pid)->get()->getRowArray();
        if(!$conversation) return $this->respond(['conversation'=>null,'messages'=>[]]);
        $messages=$db->table('support_messages')->where('conversation_id',$conversation['id'])->orderBy('id')->limit(200)->get()->getResultArray();
        $db->table('support_conversations')->where('id',$conversation['id'])->update(['player_unread_count'=>0]);
        return $this->respond(['conversation'=>$conversation,'messages'=>$messages]);
    }
    public function sendSupportMessage()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $body=trim((string)(($this->request->getJSON(true)??[])['body']??''));
        if(strlen($body)<1 || strlen($body)>5000) return $this->failValidationErrors('Message must be 1-5000 characters.');
        $db=db_connect(); $conversation=$db->table('support_conversations')->where('player_id',$pid)->get()->getRowArray();
        if(!$conversation) {
            $db->table('support_conversations')->insert(['player_id'=>$pid,'status'=>'open','last_message_preview'=>substr($body,0,500)]);
            $conversationId=(int)$db->insertID();
        } else {
            $conversationId=(int)$conversation['id'];
            $db->table('support_conversations')->where('id',$conversationId)->update(['status'=>'open','last_message_preview'=>substr($body,0,500),'last_message_at'=>date('Y-m-d H:i:s'),'admin_unread_count'=>(int)$conversation['admin_unread_count']+1]);
        }
        $db->table('support_messages')->insert(['conversation_id'=>$conversationId,'sender_type'=>'player','sender_user_id'=>$uid,'body'=>$body]);
        return $this->respondCreated(['success'=>true,'conversation_id'=>$conversationId]);
    }
}
