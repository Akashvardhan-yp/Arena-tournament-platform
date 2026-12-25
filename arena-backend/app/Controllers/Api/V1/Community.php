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
    public function creatorFeedPosts()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db=db_connect();
        $profile=$db->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        $playerId=(int)($profile['id']??0);
        $rows=$db->query(
            "SELECT cfp.id,cfp.player_id,cfp.author_role,cfp.caption,cfp.image_url,cfp.poll_id,cfp.status,cfp.created_at,
                    p.username,p.avatar_url,po.id AS poll_option_id,po.option_text AS poll_option_text,
                    po.sort_order AS poll_option_sort_order,
                    COALESCE(vote_counts.vote_count,0) AS poll_option_vote_count,
                    my_vote.option_id AS my_poll_option_id,
                    polls.question AS poll_question,polls.status AS poll_status
             FROM creator_feed_posts cfp
             JOIN player_profiles p ON p.id=cfp.player_id
             LEFT JOIN polls ON polls.id=cfp.poll_id
             LEFT JOIN poll_options po ON po.poll_id=polls.id
             LEFT JOIN (
                SELECT option_id,COUNT(*) AS vote_count FROM poll_votes GROUP BY option_id
             ) vote_counts ON vote_counts.option_id=po.id
             LEFT JOIN poll_votes my_vote ON my_vote.poll_id=polls.id AND my_vote.player_id=?
             WHERE cfp.status='published'
             ORDER BY cfp.created_at DESC,po.sort_order ASC LIMIT 500",
            [$playerId]
        )->getResultArray();
        return $this->respond(['posts'=>$rows]);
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
        $db=db_connect();
        $polls=$db->table('polls')->where('status','active')->orderBy('created_at','DESC')->limit(50)->get()->getResultArray();
        $pollIds=array_map('intval',array_column($polls,'id'));
        $optionsByPoll=[];
        if($pollIds) {
            $optionRows=$db->table('poll_options o')
                ->select('o.poll_id,o.id,o.option_text,o.sort_order,COUNT(v.id) AS votes')
                ->join('poll_votes v','v.option_id=o.id','left')
                ->whereIn('o.poll_id',$pollIds)
                ->groupBy('o.id,o.poll_id,o.option_text,o.sort_order')
                ->orderBy('o.poll_id','ASC')
                ->orderBy('o.sort_order','ASC')
                ->get()->getResultArray();
            foreach($optionRows as $option) {
                $pollId=(int)$option['poll_id'];
                unset($option['poll_id']);
                $optionsByPoll[$pollId][]=$option;
            }
        }
        foreach($polls as &$poll) $poll['options']=$optionsByPoll[(int)$poll['id']]??[];
        unset($poll);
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
    public function createCreatorFeedPost()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=strtolower($this->request->getHeaderLine('X-Arena-Authenticated-Role'));
        $db=db_connect();
        $profile=$db->table('player_profiles')->where('user_id',$uid)->get()->getRowArray();
        if(!$profile) return $this->failNotFound('Player profile not found.');
        $isAdmin=$role==='admin';
        if($role==='staff') {
            $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
            $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','community')->countAllResults()>0;
            $isAdmin=$active && $granted;
        }
        if(!$isAdmin) {
            $approved=$db->table('partner_program_applications')->where('player_id',(int)$profile['id'])->where('status','approved')->countAllResults()>0;
            if(!$approved) return $this->failForbidden('Only admin-approved partner creators can publish creator feed posts.');
        }
        $d=$this->request->getJSON(true)??[];
        $caption=trim((string)($d['caption']??''));
        $image=trim((string)($d['image_url']??$d['imageUrl']??''));
        if(strlen($caption)>5000 || !filter_var($image,FILTER_VALIDATE_URL) || !str_starts_with($image,'https://')) return $this->failValidationErrors('Provide a caption and a secure HTTPS image URL.');
        $question=trim((string)($d['poll_question']??$d['pollQuestion']??''));
        $options=$d['option_texts']??$d['optionTexts']??[];
        if($question!=='' && (!is_array($options) || count($options)<2 || count($options)>8)) return $this->failValidationErrors('A poll needs 2-8 answer options.');
        if($question==='' && !empty($options)) return $this->failValidationErrors('Poll options require a poll question.');
        $db->transBegin();
        try {
            $pollId=null;
            if($question!=='') {
                if(strlen($question)>500) throw new \InvalidArgumentException('Poll question is too long.');
                $db->table('polls')->insert(['question'=>$question,'status'=>'active','created_by'=>$uid]);
                $pollId=(int)$db->insertID();
                foreach(array_values($options) as $index=>$option) {
                    $option=trim((string)$option);
                    if($option==='') throw new \InvalidArgumentException('Poll options cannot be empty.');
                    $db->table('poll_options')->insert(['poll_id'=>$pollId,'option_text'=>substr($option,0,255),'sort_order'=>$index]);
                }
            }
            $db->table('creator_feed_posts')->insert(['player_id'=>(int)$profile['id'],'author_role'=>$isAdmin?'admin':'creator','caption'=>$caption,'image_url'=>$image,'poll_id'=>$pollId,'status'=>'pending']);
            $postId=(int)$db->insertID();
            if($db->transStatus()===false) throw new \RuntimeException('Creator feed post transaction failed.');
            $db->transCommit();
            return $this->respondCreated(['success'=>true,'id'=>$postId,'status'=>'pending']);
        } catch(\InvalidArgumentException $e) {
            $db->transRollback();
            return $this->failValidationErrors($e->getMessage());
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Creator feed post failed: '.$e->getMessage());
            return $this->failServerError('Could not create creator feed post.');
        }
    }

    public function deleteOldResolvedConversations()
    {
        $db=db_connect();
        $rows=$db->query("SELECT id FROM support_conversations WHERE status='resolved' AND resolved_at IS NOT NULL AND resolved_at < NOW() - INTERVAL 3 DAY")->getResultArray();
        if(!$rows) return $this->respond(['success'=>true,'deleted'=>0]);
        $ids=array_map('intval',array_column($rows,'id'));
        $db->table('support_conversations')->whereIn('id',$ids)->delete();
        return $this->respond(['success'=>true,'deleted'=>count($ids)]);
    }

    public function giveaways()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db=db_connect();
        $profile=$db->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        $pid=(int)($profile['id']??0);
        $rows=$db->query(
            "SELECT g.*,COALESCE(ec.entry_count,0) AS entry_count,
                    CASE WHEN mine.id IS NULL THEN 0 ELSE 1 END AS has_entered,
                    winner.username AS winner_username
             FROM giveaways g
             LEFT JOIN (SELECT giveaway_id,COUNT(*) AS entry_count FROM giveaway_entries GROUP BY giveaway_id) ec ON ec.giveaway_id=g.id
             LEFT JOIN giveaway_entries mine ON mine.giveaway_id=g.id AND mine.player_id=?
             LEFT JOIN player_profiles winner ON winner.id=g.winner_player_id
             WHERE g.status IN ('active','completed','cancelled')
             ORDER BY CASE g.status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END,g.ends_at DESC
             LIMIT 200",
            [$pid]
        )->getResultArray();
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
    public function markAllNotificationsRead()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        if($pid<1) return $this->failNotFound('Player profile not found.');
        $db=db_connect(); $db->table('notifications')->where('player_id',$pid)->where('is_read',0)->update(['is_read'=>1]);
        return $this->respond(['success'=>true,'updated'=>$db->affectedRows()]);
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
    public function markConversationReadByPlayer($conversationId)
    {
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid = $this->playerId($uid);
        $conversation = db_connect()->table('support_conversations')
            ->where('id', (int)$conversationId)->where('player_id', $pid)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        db_connect()->table('support_conversations')->where('id', (int)$conversationId)
            ->where('player_id', $pid)->update(['player_unread_count' => 0]);
        return $this->respond(['success' => true]);
    }

    public function escalateConversation($conversationId)
    {
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid = $this->playerId($uid);
        $db = db_connect();
        $conversation = $db->table('support_conversations')->where('id', (int)$conversationId)
            ->where('player_id', $pid)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        if ($conversation['status'] === 'resolved') return $this->fail('Resolved conversations must be reopened before escalation.', 409);
        $db->table('support_conversations')->where('id', (int)$conversationId)->update([
            'status' => 'open',
            'resolved_at' => null,
            'last_message_at' => date('Y-m-d H:i:s'),
        ]);
        return $this->respond(['success' => true, 'status' => 'open']);
    }

    public function reopenConversationToBot($conversationId)
    {
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid = $this->playerId($uid);
        $db = db_connect();
        $conversation = $db->table('support_conversations')->where('id', (int)$conversationId)
            ->where('player_id', $pid)->get()->getRowArray();
        if (!$conversation) return $this->failNotFound('Support conversation not found.');
        $db->table('support_conversations')->where('id', (int)$conversationId)->update([
            'status' => 'bot',
            'assigned_admin_id' => null,
            'resolved_at' => null,
        ]);
        return $this->respond(['success' => true, 'status' => 'bot']);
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
