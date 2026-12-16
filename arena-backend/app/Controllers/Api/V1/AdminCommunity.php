<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class AdminCommunity extends ResourceController
{
    protected $format='json';
    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','community')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function createPoll()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $d=$this->request->getJSON(true)??[]; $q=trim((string)($d['question']??'')); $options=array_values(array_filter(array_map(fn($v)=>trim((string)$v),(array)($d['options']??[]))));
        if(strlen($q)<5 || strlen($q)>500 || count($options)<2 || count($options)>10) return $this->failValidationErrors('Provide a question and 2-10 poll options.');
        $db=db_connect(); $db->transBegin();
        $db->table('polls')->insert(['question'=>$q,'status'=>'active','created_by'=>$actor]);
        $id=(int)$db->insertID();
        foreach($options as $index=>$option) if(strlen($option)>0 && strlen($option)<=255) $db->table('poll_options')->insert(['poll_id'=>$id,'option_text'=>$option,'sort_order'=>$index]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not create poll.'); }
        $db->transCommit();
        return $this->respondCreated(['id'=>$id]);
    }
    public function closePoll($id)
    {
        if(!$this->actor()) return $this->failForbidden('Community permission required.');
        db_connect()->table('polls')->where('id',(int)$id)->update(['status'=>'closed']);
        return $this->respond(['success'=>true]);
    }
    public function createGiveaway()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $prize=trim((string)($d['prize']??'')); $ends=$d['ends_at']??'';
        if(strlen($title)<3 || strlen($title)>180 || strlen($prize)<2 || !$ends || strtotime((string)$ends)<=time()) return $this->failValidationErrors('Provide a title, prize and future end time.');
        $db=db_connect(); $db->table('giveaways')->insert(['title'=>$title,'description'=>$d['description']??null,'prize'=>$prize,'image_url'=>$d['image_url']??null,'status'=>'active','ends_at'=>date('Y-m-d H:i:s',strtotime((string)$ends)),'created_by'=>$actor]);
        return $this->respondCreated(['id'=>(int)$db->insertID()]);
    }
    public function moderatePost($id)
    {
        if(!$this->actor()) return $this->failForbidden('Community permission required.');
        $status=(string)(($this->request->getJSON(true)??[])['status']??'');
        if(!in_array($status,['published','hidden','removed'],true)) return $this->failValidationErrors('Invalid post status.');
        db_connect()->table('community_posts')->where('id',(int)$id)->update(['status'=>$status]);
        return $this->respond(['success'=>true,'status'=>$status]);
    }
    public function creatorFeedPosts()
    {
        if(!$this->actor()) return $this->failForbidden('Community permission required.');
        $d=$this->request->getGet();
        $builder=db_connect()->table('creator_feed_posts cfp')
            ->select('cfp.*,p.username,p.avatar_url')
            ->join('player_profiles p','p.id=cfp.player_id');
        $status=trim((string)($d['status']??''));
        $search=trim((string)($d['search']??''));
        if($status!=='' && in_array($status,['pending','published','rejected','removed'],true)) $builder->where('cfp.status',$status);
        if($search!=='') $builder->groupStart()->like('cfp.caption',$search)->orLike('p.username',$search)->groupEnd();
        $rows=$builder->orderBy('cfp.created_at','DESC')->limit(min(500,max(1,(int)($d['limit']??200))))->get()->getResultArray();
        return $this->respond(['posts'=>$rows]);
    }

    public function moderateCreatorFeedPost($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $d=$this->request->getJSON(true)??[];
        $status=(string)($d['status']??'');
        if(!in_array($status,['published','rejected','removed'],true)) return $this->failValidationErrors('Choose published, rejected or removed.');
        $db=db_connect();
        $post=$db->table('creator_feed_posts')->where('id',(int)$id)->get()->getRowArray();
        if(!$post) return $this->failNotFound('Creator post not found.');
        $db->transBegin();
        $update=['status'=>$status];
        if($status==='removed') {
            $update['removed_by']=$actor;
            $update['removed_reason']=substr(trim((string)($d['reason']??'')),0,2000);
            $update['removed_at']=date('Y-m-d H:i:s');
        }
        $db->table('creator_feed_posts')->where('id',(int)$id)->update($update);
        $title=$status==='published'?'Creator post approved':($status==='rejected'?'Creator post rejected':'Creator post removed');
        $message=$status==='published'?'Your creator post is now visible in the feed.':($status==='rejected'?'Your creator post was not approved. '.trim((string)($d['reason']??'')):'Your creator post was removed. '.trim((string)($d['reason']??'')));
        $db->table('notifications')->insert(['player_id'=>(int)$post['player_id'],'title'=>$title,'message'=>substr($message,0,2000),'type'=>$status==='published'?'success':'warning']);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'creator_feed.'.$status,'entity_type'=>'creator_feed_post','entity_id'=>(int)$id,'metadata'=>json_encode(['reason'=>$d['reason']??null])]);
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not update creator post.'); }
        $db->transCommit();
        return $this->respond(['success'=>true,'status'=>$status]);
    }

    public function updateCommunityPost($id)
    {
        if(!$this->actor()) return $this->failForbidden('Community permission required.');
        $d=$this->request->getJSON(true)??[];
        $title=trim((string)($d['title']??''));
        $body=trim((string)($d['body']??''));
        $image=trim((string)($d['image_url']??$d['imageUrl']??''));
        if(strlen($title)<3 || strlen($title)>255 || strlen($body)<1 || strlen($body)>10000) return $this->failValidationErrors('Post title and body are required.');
        if($image!=='' && (!filter_var($image,FILTER_VALIDATE_URL)||!str_starts_with($image,'https://'))) return $this->failValidationErrors('Image URL must use HTTPS.');
        db_connect()->table('community_posts')->where('id',(int)$id)->update([
            'title'=>$title,'body'=>$body,'image_url'=>$image?:null,'is_pinned'=>!empty($d['is_pinned']??$d['isPinned'])?1:0
        ]);
        return $this->respond(['success'=>true]);
    }

    public function deleteCommunityPost($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $db=db_connect();
        $post=$db->table('community_posts')->where('id',(int)$id)->get()->getRowArray();
        if(!$post) return $this->failNotFound('Community post not found.');
        $db->table('community_posts')->where('id',(int)$id)->update(['status'=>'removed']);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'community.post.remove','entity_type'=>'community_post','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true]);
    }

    public function supportConversations()
    {
        if(!$this->actor()) return $this->failForbidden('Community permission required.');
        $rows=db_connect()->table('support_conversations c')->select('c.*,p.username,u.email')->join('player_profiles p','p.id=c.player_id')->join('users u','u.id=p.user_id')->orderBy('c.last_message_at','DESC')->limit(200)->get()->getResultArray();
        return $this->respond(['conversations'=>$rows]);
    }
    public function replySupport($conversationId)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $body=trim((string)(($this->request->getJSON(true)??[])['body']??''));
        if(strlen($body)<1 || strlen($body)>5000) return $this->failValidationErrors('Message must be 1-5000 characters.');
        $db=db_connect(); $conversation=$db->table('support_conversations')->where('id',(int)$conversationId)->get()->getRowArray();
        if(!$conversation) return $this->failNotFound('Support conversation not found.');
        $db->table('support_messages')->insert(['conversation_id'=>(int)$conversationId,'sender_type'=>$this->request->getHeaderLine('X-Arena-Authenticated-Role')==='admin'?'admin':'staff','sender_user_id'=>$actor,'body'=>$body]);
        $db->table('support_conversations')->where('id',(int)$conversationId)->update(['status'=>'assigned','last_message_preview'=>substr($body,0,500),'last_message_at'=>date('Y-m-d H:i:s'),'player_unread_count'=>(int)$conversation['player_unread_count']+1,'admin_unread_count'=>0]);
        return $this->respondCreated(['success'=>true]);
    }
    public function conversation($conversationId)
    {
        if (!$this->actor()) return $this->failForbidden('Community permission required.');
        $db = db_connect();
        $conversation = $db->table('support_conversations c')
            ->select('c.*,p.username,p.avatar_url,u.email')
            ->join('player_profiles p','p.id=c.player_id')
            ->join('users u','u.id=p.user_id')
            ->where('c.id',(int)$conversationId)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        $messages = $db->table('support_messages')->where('conversation_id',(int)$conversationId)
            ->orderBy('id','ASC')->limit(300)->get()->getResultArray();
        return $this->respond(['conversation'=>$conversation,'messages'=>$messages]);
    }

    public function markConversationReadByAdmin($conversationId)
    {
        if (!$this->actor()) return $this->failForbidden('Community permission required.');
        $db = db_connect();
        if (!$db->table('support_conversations')->where('id',(int)$conversationId)->countAllResults()) {
            return $this->failNotFound('Support conversation not found.');
        }
        $db->table('support_conversations')->where('id',(int)$conversationId)->update(['admin_unread_count'=>0]);
        return $this->respond(['success'=>true]);
    }

    public function resolveConversation($conversationId)
    {
        $actor = $this->actor();
        if (!$actor) return $this->failForbidden('Community permission required.');
        $db = db_connect();
        $conversation = $db->table('support_conversations')->where('id',(int)$conversationId)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        $db->table('support_conversations')->where('id',(int)$conversationId)->update([
            'status'=>'resolved','resolved_at'=>date('Y-m-d H:i:s'),'assigned_admin_id'=>$actor,
        ]);
        return $this->respond(['success'=>true,'status'=>'resolved']);
    }

    public function assignConversationAdmin($conversationId)
    {
        $actor = $this->actor();
        if (!$actor) return $this->failForbidden('Community permission required.');
        $email = strtolower(trim((string)(($this->request->getJSON(true)??[])['admin_email']??'')));
        if (!filter_var($email,FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Enter a valid admin email.');
        $db = db_connect();
        $target = $db->table('users')->where('email',$email)->where('role','admin')->where('status','active')->get()->getRowArray();
        if (!$target) return $this->failNotFound('Active admin account not found.');
        $conversation = $db->table('support_conversations')->where('id',(int)$conversationId)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        $db->table('support_conversations')->where('id',(int)$conversationId)->update([
            'assigned_admin_id'=>(int)$target['id'],'status'=>'assigned','resolved_at'=>null,
        ]);
        $db->table('audit_logs')->insert([
            'actor_user_id'=>$actor,'action'=>'support.assign','entity_type'=>'support_conversation',
            'entity_id'=>(int)$conversationId,'metadata'=>json_encode(['assigned_admin_email'=>$email]),
        ]);
        return $this->respond(['success'=>true,'assigned_admin_id'=>(int)$target['id']]);
    }

    public function broadcastNotification()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Community permission required.');
        $d=$this->request->getJSON(true)??[]; $title=trim((string)($d['title']??'')); $message=trim((string)($d['message']??''));
        if(strlen($title)<2 || strlen($title)>180 || strlen($message)<2 || strlen($message)>2000) return $this->failValidationErrors('Notification title and message are required.');
        $db=db_connect();
        if(!empty($d['user_id'])) {
            $profile=$db->table('player_profiles')->where('user_id',(int)$d['user_id'])->get()->getRowArray();
            if(!$profile) return $this->failNotFound('Player not found.');
            $db->table('notifications')->insert(['player_id'=>$profile['id'],'title'=>$title,'message'=>$message,'type'=>'admin']);
            $count=1;
        } else {
            $db->query("INSERT INTO notifications (player_id,title,message,type) SELECT id,?,?, 'admin' FROM player_profiles",[$title,$message]);
            $count=$db->affectedRows();
        }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'notification.broadcast','entity_type'=>'notification','metadata'=>json_encode(['count'=>$count])]);
        return $this->respond(['success'=>true,'created'=>$count]);
    }
}
