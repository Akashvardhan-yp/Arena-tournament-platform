<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class AdminCompetition extends ResourceController
{
    protected $format='json';
    private function adminId(): int
    {
        return $this->request->getHeaderLine('X-Arena-Authenticated-Role')==='admin'?(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'):0;
    }

    private function canPermission(string $permission): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid;
        if($role!=='staff') return 0;
        $db=db_connect();
        $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key',$permission)->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }

    public function createTournament()
    {
        $admin=$this->canPermission('tournament'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[];
        $title=trim((string)($d['title']??'')); $game=(int)($d['game_id']??0); $fee=(int)($d['entry_fee_paise']??0);
        $max=(int)($d['max_participants']??0); $start=$d['start_time']??null;
        if(strlen($title)<3 || strlen($title)>180 || $game<1 || $fee<0 || $max<1 || !$start || strtotime((string)$start)===false) return $this->failValidationErrors('Provide a title, game, start time and positive slot capacity.');
        $db=db_connect();
        if(!$db->table('games')->where('id',$game)->where('is_active',1)->countAllResults()) return $this->failValidationErrors('Select an active game.');
        $mode=empty($d['mode_id'])?null:(int)$d['mode_id'];
        if($mode && !$db->table('game_modes')->where('id',$mode)->where('game_id',$game)->countAllResults()) return $this->failValidationErrors('Selected mode does not belong to this game.');
        $status=in_array(($d['status']??'upcoming'),['draft','upcoming','registration_open'],true)?$d['status']:'upcoming';
        $allowedCategories=['regular','saturday_special','sunday_special','premium','challenger','elite','creator','igl'];
        $category=strtolower(trim((string)($d['category']??(!empty($d['is_igl'])?'igl':'regular'))));
        if(!in_array($category,$allowedCategories,true)) return $this->failValidationErrors('Select a valid tournament category.');
        $isSunday=($category==='sunday_special'||!empty($d['is_sunday_special']))?1:0;
        if($isSunday) $category='sunday_special';
        $teamOverride=isset($d['team_size_override'])?(int)$d['team_size_override']:null;
        if($teamOverride!==null && ($teamOverride<1 || $teamOverride>100)) return $this->failValidationErrors('Team size override must be between 1 and 100.');
        $db->table('tournaments')->insert([
            'game_id'=>$game,'mode_id'=>$mode,'title'=>$title,'status'=>$status,'entry_fee_paise'=>$fee,
            'prize_pool_paise'=>max(0,(int)($d['prize_pool_paise']??0)),'max_participants'=>$max,'registered_count'=>0,
            'rules'=>substr((string)($d['rules']??''),0,20000),'banner_url'=>$d['banner_url']??null,
            'start_time'=>date('Y-m-d H:i:s',strtotime((string)$start)),
            'end_time'=>!empty($d['end_time'])?date('Y-m-d H:i:s',strtotime((string)$d['end_time'])):null,
            'is_featured'=>!empty($d['is_featured'])?1:0,'is_igl'=>($category==='igl'||!empty($d['is_igl']))?1:0,
            'category'=>$category,'is_sunday_special'=>$isSunday,'entry_coins'=>max(0,(int)($d['entry_coins']??0)),
            'arena_pass_eligible'=>!empty($d['arena_pass_eligible'])?1:0,'arena_pass_early_access'=>!empty($d['arena_pass_early_access'])?1:0,
            'per_kill_amount_paise'=>max(0,(int)($d['per_kill_amount_paise']??0)),'team_size_override'=>$teamOverride,
            'room_id'=>$d['room_id']??null,'room_password'=>$d['room_password']??null,
            'room_reveal_at'=>!empty($d['room_reveal_at'])?date('Y-m-d H:i:s',strtotime((string)$d['room_reveal_at'])):null,
            'check_in_opens_at'=>!empty($d['check_in_opens_at'])?date('Y-m-d H:i:s',strtotime((string)$d['check_in_opens_at'])):null,
            'check_in_closes_at'=>!empty($d['check_in_closes_at'])?date('Y-m-d H:i:s',strtotime((string)$d['check_in_closes_at'])):null,
        ]);
        $id=(int)$db->insertID();
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'tournament.create','entity_type'=>'tournament','entity_id'=>$id]);
        return $this->respondCreated(['id'=>$id,'message'=>'Tournament created.']);
    }

    public function updateTournament($id)
    {
        $admin=$this->canPermission('tournament'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $db=db_connect();
        if(!$db->table('tournaments')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Tournament not found.');
        if(($d['status']??null)==='cancelled') return $this->fail('Use the cancellation workflow so registered players are refunded atomically.',409);
        $allowed=['title','status','entry_fee_paise','prize_pool_paise','max_participants','rules','banner_url','start_time','end_time','is_featured','is_igl','room_id','room_password','room_reveal_at','check_in_opens_at','check_in_closes_at','category','is_sunday_special','entry_coins','arena_pass_eligible','arena_pass_early_access','per_kill_amount_paise','team_size_override'];
        $update=[];
        foreach($allowed as $field) if(array_key_exists($field,$d)) $update[$field]=$d[$field];
        foreach(['start_time','end_time','room_reveal_at','check_in_opens_at','check_in_closes_at'] as $field) if(isset($update[$field]) && $update[$field]!=='') $update[$field]=date('Y-m-d H:i:s',strtotime((string)$update[$field]));
        if(isset($update['entry_fee_paise']) && (int)$update['entry_fee_paise']<0) return $this->failValidationErrors('Entry fee cannot be negative.');
        if(isset($update['category'])) {
            $allowedCategories=['regular','saturday_special','sunday_special','premium','challenger','elite','creator','igl'];
            $update['category']=strtolower(trim((string)$update['category']));
            if(!in_array($update['category'],$allowedCategories,true)) return $this->failValidationErrors('Select a valid tournament category.');
            if($update['category']==='sunday_special') $update['is_sunday_special']=1;
        }
        if(isset($update['team_size_override']) && $update['team_size_override']!==null && ((int)$update['team_size_override']<1 || (int)$update['team_size_override']>100)) return $this->failValidationErrors('Team size override must be between 1 and 100.');
        foreach(['is_sunday_special','arena_pass_eligible','arena_pass_early_access','is_igl'] as $flag) if(isset($update[$flag])) $update[$flag]=!empty($update[$flag])?1:0;
        if(!empty($update['is_sunday_special'])) $update['category']='sunday_special';
        if(array_key_exists('category',$update)) $update['is_igl']=$update['category']==='igl'?1:0;
        foreach(['entry_coins','per_kill_amount_paise'] as $amountField) if(isset($update[$amountField]) && (int)$update[$amountField]<0) return $this->failValidationErrors('Tournament coin and per-kill values cannot be negative.');
        if(isset($update['max_participants']) && (int)$update['max_participants']<(int)($db->table('tournaments')->select('registered_count')->where('id',(int)$id)->get()->getRowArray()['registered_count']??0)) return $this->failValidationErrors('Capacity cannot be lower than current registrations.');
        if(!$update) return $this->failValidationErrors('No editable fields supplied.');
        $db->table('tournaments')->where('id',(int)$id)->update($update);
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'tournament.update','entity_type'=>'tournament','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true]);
    }

    public function createMatch($id)
    {
        $admin=$this->canPermission('tournament'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $db=db_connect();
        if(!$db->table('tournaments')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Tournament not found.');
        foreach(['player_a_id','player_b_id'] as $field) {
            if(!empty($d[$field]) && !$db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',(int)$d[$field])->countAllResults()) return $this->failValidationErrors('Match participants must be registered players in this tournament.');
        }
        $db->table('matches')->insert([
            'tournament_id'=>(int)$id,'round_number'=>max(1,(int)($d['round_number']??1)),
            'match_number'=>max(1,(int)($d['match_number']??1)),
            'player_a_id'=>!empty($d['player_a_id'])?(int)$d['player_a_id']:null,
            'player_b_id'=>!empty($d['player_b_id'])?(int)$d['player_b_id']:null,
            'scheduled_at'=>!empty($d['scheduled_at'])?date('Y-m-d H:i:s',strtotime((string)$d['scheduled_at'])):null,
            'room_id'=>$d['room_id']??null,'room_password'=>$d['room_password']??null,
            'status'=>!empty($d['scheduled_at'])?'scheduled':'pending',
        ]);
        $matchId=(int)$db->insertID();
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'match.create','entity_type'=>'match','entity_id'=>$matchId]);
        return $this->respondCreated(['id'=>$matchId]);
    }

    public function deleteMatch($matchId)
    {
        $actor=$this->canPermission('tournament');
        if(!$actor) return $this->failForbidden('Tournament permission required.');
        $db=db_connect();
        $db->transBegin();
        try {
            $match=$db->query('SELECT * FROM matches WHERE id=? FOR UPDATE',[(int)$matchId])->getRowArray();
            if(!$match) { $db->transRollback(); return $this->failNotFound('Match not found.'); }
            if($db->table('match_results')->where('match_id',(int)$matchId)->countAllResults()>0) {
                $db->transRollback();
                return $this->fail('A match with recorded results cannot be deleted. Correct or reverse its results through the result workflow.',409);
            }
            $db->table('matches')->where('id',(int)$matchId)->delete();
            $db->table('audit_logs')->insert([
                'actor_user_id'=>$actor,'action'=>'match.delete','entity_type'=>'match',
                'entity_id'=>(int)$matchId,
                'metadata'=>json_encode(['tournament_id'=>(int)$match['tournament_id']]),
            ]);
            if($db->transStatus()===false) throw new \RuntimeException('Match deletion transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'deleted_match_id'=>(int)$matchId]);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error','Match deletion failed: '.$e->getMessage());
            return $this->failServerError('Could not delete match.');
        }
    }

    public function saveMatchResult($matchId)
    {
        $admin=$this->canPermission('tournament'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $db=db_connect(); $db->transBegin();
        try {
            $match=$db->query('SELECT * FROM matches WHERE id=? FOR UPDATE',[(int)$matchId])->getRowArray();
            if(!$match) { $db->transRollback(); return $this->failNotFound('Match not found.'); }
            $winner=isset($d['winner_id'])?(int)$d['winner_id']:0;
            if($winner && !in_array($winner,[(int)$match['player_a_id'],(int)$match['player_b_id']],true)) { $db->transRollback(); return $this->failValidationErrors('Winner must be one of the match participants.'); }
            $db->table('matches')->where('id',(int)$matchId)->update([
                'player_a_score'=>isset($d['player_a_score'])?(int)$d['player_a_score']:null,
                'player_b_score'=>isset($d['player_b_score'])?(int)$d['player_b_score']:null,
                'winner_id'=>$winner?:null,'status'=>'completed',
            ]);
            $rankings=is_array($d['results']??null)?$d['results']:[];
            foreach($rankings as $result) {
                $user=(int)($result['user_id']??0); $rank=(int)($result['rank_position']??0);
                if($user<1 || $rank<1) throw new \InvalidArgumentException('Each result requires user_id and rank_position.');
                $db->query('INSERT INTO match_results (match_id,user_id,rank_position,kills,points) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE rank_position=VALUES(rank_position),kills=VALUES(kills),points=VALUES(points)',[(int)$matchId,$user,$rank,max(0,(int)($result['kills']??0)),(int)($result['points']??0)]);
            }
            $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'match.result.save','entity_type'=>'match','entity_id'=>(int)$matchId]);
            if($db->transStatus()===false) throw new \RuntimeException('Match result transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'match_id'=>(int)$matchId]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Match result save failed: '.$e->getMessage());
            return $this->failServerError('Could not save match result.');
        }
    }

    public function saveSchedule($id=null)
    {
        $admin=$this->canPermission('tournament_schedule'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $game=(int)($d['game_id']??0);
        if($game<1 || trim((string)($d['title_template']??''))==='' || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/',(string)($d['daily_time']??''))) return $this->failValidationErrors('Game, title template and valid daily time are required.');
        $db=db_connect();
        $row=['game_id'=>$game,'mode_id'=>!empty($d['mode_id'])?(int)$d['mode_id']:null,'title_template'=>substr(trim($d['title_template']),0,180),'daily_time'=>$d['daily_time'],'max_participants'=>max(1,(int)($d['max_participants']??0)),'entry_fee_paise'=>max(0,(int)($d['entry_fee_paise']??0)),'prize_pool_paise'=>max(0,(int)($d['prize_pool_paise']??0)),'rules'=>$d['rules']??null,'banner_url'=>$d['banner_url']??null,'is_featured'=>!empty($d['is_featured'])?1:0,'is_igl'=>!empty($d['is_igl'])?1:0,'reserve_all_slots'=>!empty($d['reserve_all_slots'])?1:0,'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1];
        if($id) $db->table('tournament_schedules')->where('id',(int)$id)->update($row);
        else { $db->table('tournament_schedules')->insert($row); $id=(int)$db->insertID(); }
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'tournament.schedule.save','entity_type'=>'tournament_schedule','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function generateDailyRuns()
    {
        $admin=$this->canPermission('tournament_schedule'); if(!$admin) return $this->failForbidden('Administrator access required.');
        $date=(string)(($this->request->getJSON(true)??[])['date']??date('Y-m-d'));
        $dt=\DateTime::createFromFormat('Y-m-d',$date);
        if(!$dt || $dt->format('Y-m-d')!==$date) return $this->failValidationErrors('Date must be YYYY-MM-DD.');
        $db=db_connect(); $schedules=$db->table('tournament_schedules')->where('is_active',1)->get()->getResultArray(); $created=0;
        foreach($schedules as $schedule) {
            if($db->table('tournament_schedule_runs')->where('schedule_id',$schedule['id'])->where('run_date',$date)->countAllResults()) continue;
            $start=$date.' '.$schedule['daily_time'];
            $db->transBegin();
            $db->table('tournaments')->insert(['game_id'=>$schedule['game_id'],'mode_id'=>$schedule['mode_id'],'title'=>str_replace('{{date}}',$date,$schedule['title_template']),'status'=>'upcoming','entry_fee_paise'=>$schedule['entry_fee_paise'],'prize_pool_paise'=>$schedule['prize_pool_paise'],'max_participants'=>$schedule['max_participants'],'rules'=>$schedule['rules'],'banner_url'=>$schedule['banner_url'],'start_time'=>$start,'is_featured'=>$schedule['is_featured'],'is_igl'=>$schedule['is_igl']]);
            $tid=(int)$db->insertID();
            $db->table('tournament_schedule_runs')->insert(['schedule_id'=>$schedule['id'],'run_date'=>$date,'tournament_id'=>$tid]);
            if(!empty($schedule['reserve_all_slots'])) { for($slot=1;$slot<=(int)$schedule['max_participants'];$slot++) $db->table('tournament_reserved_slots')->insert(['tournament_id'=>$tid,'slot_number'=>$slot,'reserved_by_user_id'=>$admin,'reason'=>'Schedule reserved all slots']); }
            if($db->transStatus()===false) { $db->transRollback(); throw new \RuntimeException('Could not create scheduled tournament.'); }
            $db->transCommit(); $created++;
        }
        $db->table('audit_logs')->insert(['actor_user_id'=>$admin,'action'=>'tournament.schedule.generate','entity_type'=>'date','metadata'=>json_encode(['date'=>$date,'created'=>$created])]);
        return $this->respond(['success'=>true,'date'=>$date,'created'=>$created]);
    }
    public function listSchedules()
    {
        if(!$this->canPermission('tournament_schedule')) return $this->failForbidden('Tournament schedule permission required.');
        $rows=db_connect()->table('tournament_schedules s')->select('s.*,g.name AS game_name,m.name AS mode_name')->join('games g','g.id=s.game_id')->join('game_modes m','m.id=s.mode_id','left')->orderBy('s.daily_time')->get()->getResultArray();
        return $this->respond(['schedules'=>$rows]);
    }

    public function deleteSchedule($id)
    {
        if(!$this->canPermission('tournament_schedule')) return $this->failForbidden('Tournament schedule permission required.');
        db_connect()->table('tournament_schedules')->where('id',(int)$id)->update(['is_active'=>0]);
        return $this->respond(['success'=>true]);
    }

    public function generateSchedule($id)
    {
        $actor=$this->canPermission('tournament_schedule'); if(!$actor) return $this->failForbidden('Tournament schedule permission required.');
        $date=(string)(($this->request->getJSON(true)??[])['date']??date('Y-m-d'));
        $dt=\DateTime::createFromFormat('Y-m-d',$date);
        if(!$dt || $dt->format('Y-m-d')!==$date) return $this->failValidationErrors('Date must be YYYY-MM-DD.');
        $db=db_connect(); $schedule=$db->table('tournament_schedules')->where('id',(int)$id)->where('is_active',1)->get()->getRowArray();
        if(!$schedule) return $this->failNotFound('Active schedule not found.');
        if($db->table('tournament_schedule_runs')->where('schedule_id',(int)$id)->where('run_date',$date)->countAllResults()) return $this->fail('This schedule already generated a tournament for that date.',409);
        $db->transBegin();
        $db->table('tournaments')->insert(['game_id'=>$schedule['game_id'],'mode_id'=>$schedule['mode_id'],'title'=>str_replace('{{date}}',$date,$schedule['title_template']),'status'=>'upcoming','entry_fee_paise'=>$schedule['entry_fee_paise'],'prize_pool_paise'=>$schedule['prize_pool_paise'],'max_participants'=>$schedule['max_participants'],'rules'=>$schedule['rules'],'banner_url'=>$schedule['banner_url'],'start_time'=>$date.' '.$schedule['daily_time'],'is_featured'=>$schedule['is_featured'],'is_igl'=>$schedule['is_igl']]);
        $tid=(int)$db->insertID();
        $db->table('tournament_schedule_runs')->insert(['schedule_id'=>(int)$id,'run_date'=>$date,'tournament_id'=>$tid]);
        if(!empty($schedule['reserve_all_slots'])) {
            for($slot=1;$slot<=(int)$schedule['max_participants'];$slot++) $db->table('tournament_reserved_slots')->insert(['tournament_id'=>$tid,'slot_number'=>$slot,'reserved_by_user_id'=>$actor,'reason'=>'Schedule reserved all slots']);
        }
        if($db->transStatus()===false) { $db->transRollback(); return $this->failServerError('Could not generate scheduled tournament.'); }
        $db->transCommit();
        return $this->respondCreated(['success'=>true,'tournament_id'=>$tid,'date'=>$date]);
    }

}
