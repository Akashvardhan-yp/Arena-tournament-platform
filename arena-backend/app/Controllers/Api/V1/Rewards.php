<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Rewards extends ResourceController
{
    protected $format='json';
    private function playerId(int $uid): int
    {
        $r=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($r['id']??0);
    }
    public function dailyStatus()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $today=date('Y-m-d');
        $db=db_connect(); $profile=$db->table('player_profiles')->where('id',$pid)->get()->getRowArray();
        $quest=$db->table('daily_quests')->where('player_id',$pid)->where('quest_date',$today)->get()->getRowArray();
        $settings=$db->table('economy_settings')->where('id',1)->get()->getRowArray();
        $yesterday=$db->table('daily_quests')->where('player_id',$pid)->where('quest_date',date('Y-m-d',strtotime('-1 day')))->get()->getRowArray();
        $streak=$yesterday && (int)$yesterday['claimed']===1 ? (int)$yesterday['checkin_streak']+1 : 1;
        $reward=(int)$settings['daily_checkin_coins']+min(7,max(0,$streak-1))*(int)$settings['daily_streak_bonus_coins'];
        return $this->respond(['date'=>$today,'quest'=>$quest,'current_streak'=>$quest?(int)$quest['checkin_streak']:$streak,'reward_coins'=>$reward,'claimed'=>(bool)($quest['claimed']??false),'points'=>(int)($profile['points']??0)]);
    }
    public function claimDailyCheckin()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $today=date('Y-m-d'); $db=db_connect();
        $db->transBegin();
        try {
            $profile=$db->query('SELECT * FROM player_profiles WHERE id=? FOR UPDATE',[$pid])->getRowArray();
            if(!$profile) { $db->transRollback(); return $this->failNotFound('Player profile not found.'); }
            $quest=$db->query('SELECT * FROM daily_quests WHERE player_id=? AND quest_date=? FOR UPDATE',[$pid,$today])->getRowArray();
            if($quest && (int)$quest['claimed']===1) { $db->transRollback(); return $this->respond(['success'=>true,'claimed'=>true,'already_checked_in'=>true,'reward_coins'=>0,'streak'=>(int)$quest['checkin_streak'],'points'=>(int)$profile['points']]); }
            $yesterday=$db->table('daily_quests')->where('player_id',$pid)->where('quest_date',date('Y-m-d',strtotime('-1 day')))->get()->getRowArray();
            $streak=$yesterday && (int)$yesterday['claimed']===1 ? (int)$yesterday['checkin_streak']+1 : 1;
            $settings=$db->table('economy_settings')->where('id',1)->get()->getRowArray();
            $reward=(int)$settings['daily_checkin_coins']+min(7,max(0,$streak-1))*(int)$settings['daily_streak_bonus_coins'];
            if($quest) $db->table('daily_quests')->where('id',$quest['id'])->update(['checked_in'=>1,'checkin_streak'=>$streak,'claimed'=>1,'claimed_at'=>date('Y-m-d H:i:s')]);
            else $db->table('daily_quests')->insert(['player_id'=>$pid,'quest_date'=>$today,'checked_in'=>1,'checkin_streak'=>$streak,'claimed'=>1,'claimed_at'=>date('Y-m-d H:i:s')]);
            $db->table('player_profiles')->where('id',$pid)->set('points','points+'.$reward,false)->update();
            $db->table('coin_transactions')->insert(['player_id'=>$pid,'type'=>'daily_checkin','amount'=>$reward,'reference_note'=>'Daily check-in reward']);
            if($db->transStatus()===false) throw new \RuntimeException('Daily check-in transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'claimed'=>true,'reward_coins'=>$reward,'streak'=>$streak,'points'=>(int)$profile['points']+$reward]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Daily check-in failed: '.$e->getMessage());
            return $this->failServerError('Could not claim daily reward.');
        }
    }
    public function dailyHistory()
    {
        $pid=$this->playerId((int)$this->request->getHeaderLine('X-Arena-Authenticated-User'));
        $rows=db_connect()->table('daily_quests')->where('player_id',$pid)->orderBy('quest_date','DESC')->limit(90)->get()->getResultArray();
        return $this->respond(['history'=>$rows]);
    }
    public function publicEconomySettings()
    {
        $row=db_connect()->table('economy_settings')->where('id',1)->get()->getRowArray();
        return $this->respond(['settings'=>[
            'max_bonus_percent_per_entry'=>(float)$row['max_bonus_percent_per_entry'],
            'daily_checkin_coins'=>(int)$row['daily_checkin_coins'],
            'daily_streak_bonus_coins'=>(int)$row['daily_streak_bonus_coins'],
            'min_deposit_paise'=>(int)$row['min_deposit_paise'],
            'max_deposit_paise'=>(int)$row['max_deposit_paise'],
            'min_withdrawal_paise'=>(int)$row['min_withdrawal_paise'],
        ]]);
    }

    public function economySettings()
    {
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role!=='admin') return $this->failForbidden('Administrator access required.');
        $row=db_connect()->table('economy_settings')->where('id',1)->get()->getRowArray();
        return $this->respond(['settings'=>$row]);
    }
    public function updateEconomySettings()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        if($this->request->getHeaderLine('X-Arena-Authenticated-Role')!=='admin') return $this->failForbidden('Administrator access required.');
        $d=$this->request->getJSON(true)??[]; $allowed=['max_bonus_percent_per_entry','min_deposit_paise','max_deposit_paise','min_withdrawal_paise','deposit_fee_basis_points','withdrawal_fee_basis_points','daily_withdrawal_amount_cap_paise','daily_withdrawal_request_cap','withdrawal_cancel_minutes','transfer_fee_basis_points','daily_checkin_coins','daily_streak_bonus_coins','referral_reward_paise','referral_qualifying_deposit_paise'];
        $row=[]; foreach($allowed as $field) if(array_key_exists($field,$d)) $row[$field]=$d[$field];
        if(!$row) return $this->failValidationErrors('No economy settings supplied.');
        if(isset($row['max_bonus_percent_per_entry'])) $row['max_bonus_percent_per_entry']=max(0,min(100,(float)$row['max_bonus_percent_per_entry']));
        foreach($row as $key=>$value) if($key!=='max_bonus_percent_per_entry') $row[$key]=max(0,(int)$value);
        db_connect()->table('economy_settings')->where('id',1)->update($row);
        db_connect()->table('audit_logs')->insert(['actor_user_id'=>$uid,'action'=>'economy.settings.update','entity_type'=>'economy_settings','entity_id'=>1]);
        return $this->respond(['success'=>true]);
    }
}
