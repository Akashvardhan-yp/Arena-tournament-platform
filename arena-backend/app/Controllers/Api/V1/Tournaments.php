<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Tournaments extends ResourceController
{
    protected $format='json';

    private function canManageTournament(): bool
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return true;
        if($role!=='staff') return false;
        $db=db_connect();
        return $db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0
            && $db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','tournament')->countAllResults()>0;
    }

    public function activeFreeRegistration()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $exclude=(int)$this->request->getGet('exclude_tournament_id');
        $row=db_connect()->table('tournament_registrations r')
            ->select('r.id,r.tournament_id,t.title,t.start_time,t.end_time')
            ->join('tournaments t','t.id=r.tournament_id')
            ->where('r.user_id',$uid)->whereIn('r.status',['registered','checked_in'])
            ->where('t.is_sunday_special',0)->where('t.entry_fee_paise',0)
            ->whereIn('t.status',['upcoming','registration_open','live'])
            ->groupStart()->where('t.end_time',null)->orWhere('t.end_time >',date('Y-m-d H:i:s'))->groupEnd()
            ->where('t.id !=',$exclude)->orderBy('r.registered_at','DESC')->get()->getRowArray();
        return $this->respond(['registration'=>$row]);
    }

    public function tierEligibility($id)
    {
        $rows=db_connect()->table('arena_pass_plans pl')
            ->select('pl.id AS plan_id,pl.tier_key,pl.name AS plan_name,te.id AS eligibility_id,te.early_access_minutes,IF(te.id IS NULL,0,1) AS is_eligible')
            ->join('tournament_tier_eligibility te','te.plan_id=pl.id AND te.tournament_id='.(int)$id,'left')
            ->where('pl.is_active',1)->orderBy('pl.sort_order')->get()->getResultArray();
        return $this->respond(['tiers'=>$rows]);
    }

    public function setTierEligibility($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role'); $db=db_connect();
        if($role!=='admin') {
            $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
            $grant=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','tournament')->countAllResults()>0;
            if($role!=='staff'||!$active||!$grant) return $this->failForbidden('Tournament permission required.');
        }
        $payload=$this->request->getJSON(true)??[]; $tiers=$payload['tiers']??[];
        if(!is_array($tiers)||count($tiers)>50) return $this->failValidationErrors('Provide a valid tier list.');
        $db->transBegin();
        try {
            if(!$db->query('SELECT id FROM tournaments WHERE id=? FOR UPDATE',[(int)$id])->getRowArray()) { $db->transRollback(); return $this->failNotFound('Tournament not found.'); }
            $db->table('tournament_tier_eligibility')->where('tournament_id',(int)$id)->delete();
            $insert=[]; $early=false; $seen=[];
            foreach($tiers as $tier) {
                $planId=(int)($tier['planId']??$tier['plan_id']??0); $minutes=max(0,min(1440,(int)($tier['earlyAccessMinutes']??$tier['early_access_minutes']??0)));
                if($planId<1||isset($seen[$planId])) continue;
                if(!$db->table('arena_pass_plans')->where('id',$planId)->where('is_active',1)->countAllResults()) continue;
                $seen[$planId]=true; $insert[]=['tournament_id'=>(int)$id,'plan_id'=>$planId,'early_access_minutes'=>$minutes]; if($minutes>0)$early=true;
            }
            if($insert) $db->table('tournament_tier_eligibility')->insertBatch($insert);
            $db->table('tournaments')->where('id',(int)$id)->update(['arena_pass_eligible'=>$insert?1:0,'arena_pass_early_access'=>$early?1:0]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$uid,'action'=>'tournament.pass_tier_eligibility.update','entity_type'=>'tournament','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Tournament tier eligibility transaction failed.');
            $db->transCommit(); return $this->respond(['success'=>true,'eligible_tiers'=>count($insert),'early_access_enabled'=>$early]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Tier eligibility update failed: '.$e->getMessage());
            return $this->failServerError('Could not save Arena Pass eligibility.');
        }
    }

    public function index()
    {
        $db=db_connect();
        $builder=$db->table('tournaments t')
            ->select('t.id,t.game_id,t.mode_id,t.title,t.status,t.entry_fee_paise,t.prize_pool_paise,t.max_participants,t.registered_count,t.rules,t.banner_url,t.start_time,t.end_time,t.is_featured,t.is_igl,t.category,t.is_sunday_special,t.entry_coins,t.arena_pass_eligible,t.arena_pass_early_access,t.per_kill_amount_paise,t.team_size_override,g.name AS game_name,g.slug AS game_slug,g.icon_url AS game_icon_url,m.name AS mode_name,m.team_size,m.mode_type')
            ->join('games g','g.id=t.game_id')->join('game_modes m','m.id=t.mode_id','left')
            ->whereIn('t.status',['upcoming','registration_open','full','live','completed','cancelled']);
        if (!\App\Libraries\MoneyFeaturePolicy::isEnabled()) {
            $builder->where('t.entry_fee_paise',0)
                ->where('t.prize_pool_paise',0)
                ->where('t.per_kill_amount_paise',0)
                ->where('t.is_sunday_special',0)
                ->where('t.entry_coins',0);
        }
        $gameId=(int)$this->request->getGet('game_id');
        $modeId=(int)$this->request->getGet('mode_id');
        $status=trim((string)$this->request->getGet('status'));
        if($gameId>0) $builder->where('t.game_id',$gameId);
        if($modeId>0) $builder->where('t.mode_id',$modeId);
        if($status==='upcoming') $builder->whereIn('t.status',['upcoming','registration_open','full']);
        elseif(in_array($status,['live','completed','cancelled'],true)) $builder->where('t.status',$status);
        $rows=$builder->orderBy('t.start_time','ASC')->limit(300)->get()->getResultArray();
        return $this->respond(['tournaments'=>$rows]);
    }

    public function show($id = null)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        $db=db_connect();
        $t=$db->table('tournaments t')->select('t.*,g.name AS game_name,g.slug AS game_slug,g.icon_url AS game_icon_url,m.name AS mode_name,m.team_size,m.mode_type')
            ->join('games g','g.id=t.game_id')->join('game_modes m','m.id=t.mode_id','left')
            ->where('t.id',(int)$id)->get()->getRowArray();
        if(!$t) return $this->failNotFound('Tournament not found.');
        $admin=$this->canManageTournament();
        $hasGamingMoney=(int)$t['entry_fee_paise']>0
            || (int)$t['prize_pool_paise']>0
            || (int)$t['per_kill_amount_paise']>0
            || (int)$t['is_sunday_special']===1
            || (int)($t['entry_coins']??0)>0;
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled() && !$admin && $hasGamingMoney) {
            return $this->failNotFound('This tournament is unavailable in your market.');
        }
        $registration=$db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',$uid)->get()->getRowArray();
        $checkInOpens=$t['check_in_opens_at']?strtotime($t['check_in_opens_at']):($t['start_time']?strtotime($t['start_time'])-15*60:0);
        $checkInCloses=$t['check_in_closes_at']?strtotime($t['check_in_closes_at']):($t['start_time']?strtotime($t['start_time'])+5*60:0);
        $t['check_in_available']=(bool)(in_array($t['status'],['upcoming','registration_open','live','full'],true) && $checkInOpens && $checkInCloses && time()>=$checkInOpens && time()<=$checkInCloses);
        $reveal=$t['room_reveal_at'] ?: ($t['start_time'] ? date('Y-m-d H:i:s',strtotime($t['start_time'])-15*60) : null);
        $roomVisible=$admin || ($registration && $reveal && $reveal<=date('Y-m-d H:i:s'));
        $roomId=$t['room_id']??null; $roomPassword=$t['room_password']??null;
        $slots=$db->table('tournament_registration_slots')->select('slot_number,in_game_name,team_index,team_slot')->where('tournament_id',(int)$id)->orderBy('slot_number')->get()->getResultArray();
        $reserved=$db->table('tournament_reserved_slots')->select('slot_number,team_index,team_slot,reason')->where('tournament_id',(int)$id)->orderBy('slot_number')->get()->getResultArray();
        $locks=$db->table('tournament_slot_locks')->select('slot_number,expires_at')->where('tournament_id',(int)$id)->where('expires_at >',date('Y-m-d H:i:s'))->where('locked_by_user_id !=',$uid)->get()->getResultArray();
        unset($t['room_id'],$t['room_password']);
        if($roomVisible) { $t['room_id']=$roomId; $t['room_password']=$roomPassword; }
        return $this->respond(['tournament'=>$t,'is_registered'=>(bool)$registration,'registration'=>$registration,'slots'=>$slots,'reserved_slots'=>$reserved,'locked_slots'=>$locks,'room_visible'=>$roomVisible]);
    }

    public function matches($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $admin=$this->canManageTournament();
        $db=db_connect();
        if(!$db->table('tournaments')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Tournament not found.');
        $registration=$db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',$uid)->get()->getRowArray();
        if(!$admin && !$registration) return $this->failForbidden('Tournament match details are available to registered players.');
        $rows=$db->table('matches')->where('tournament_id',(int)$id)->orderBy('round_number','ASC')->orderBy('match_number','ASC')->limit(200)->get()->getResultArray();

        $matchIds=array_map('intval',array_column($rows,'id'));
        $resultsByMatch=[];
        if($matchIds) {
            $resultRows=$db->table('match_results r')
                ->select('r.match_id,r.user_id,p.username,r.rank_position,r.kills,r.points')
                ->join('player_profiles p','p.user_id=r.user_id','left')
                ->whereIn('r.match_id',$matchIds)
                ->orderBy('r.rank_position','ASC')
                ->get()->getResultArray();
            foreach($resultRows as $result) {
                $matchId=(int)$result['match_id'];
                unset($result['match_id']);
                $resultsByMatch[$matchId][]=$result;
            }
        }

        foreach($rows as &$match) {
            $roomId=$match['room_id']??null;
            $roomPassword=$match['room_password']??null;
            $revealAt=!empty($match['scheduled_at'])?strtotime($match['scheduled_at'])-15*60:null;
            $visible=$admin || ($registration && $revealAt!==null && $revealAt<=time());
            unset($match['room_id'],$match['room_password']);
            if($visible) {
                $match['room_id']=$roomId;
                $match['room_password']=$roomPassword;
            }
            $match['room_visible']=(bool)$visible;
            $match['results']=$resultsByMatch[(int)$match['id']]??[];
        }
        unset($match);
        return $this->respond(['matches'=>$rows]);
    }

    public function holdSlots($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $data=$this->request->getJSON(true)??[];
        $slots=array_values(array_unique(array_map('intval',(array)($data['slot_numbers']??[]))));
        if(!$slots || count($slots)>30 || min($slots)<1) return $this->failValidationErrors('Select 1 to 30 valid slots.');
        $db=db_connect(); $db->transBegin();
        try {
            $t=$db->query('SELECT * FROM tournaments WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$t || !in_array($t['status'],['upcoming','registration_open','live'],true) || (int)$t['max_participants']<max($slots)) { $db->transRollback(); return $this->fail('Tournament is not accepting these slots.',409); }
            $ph=implode(',',array_fill(0,count($slots),'?'));
            $occupied=$db->query("SELECT slot_number FROM tournament_registration_slots WHERE tournament_id=? AND slot_number IN ($ph) FOR UPDATE",array_merge([(int)$id],$slots))->getResultArray();
            $reserved=$db->query("SELECT slot_number FROM tournament_reserved_slots WHERE tournament_id=? AND slot_number IN ($ph) FOR UPDATE",array_merge([(int)$id],$slots))->getResultArray();
            if($occupied || $reserved) { $db->transRollback(); return $this->fail('One or more selected slots are already booked.',409); }
            $expires=date('Y-m-d H:i:s',time()+300);
            foreach($slots as $slot) {
                $lock=$db->query('SELECT * FROM tournament_slot_locks WHERE tournament_id=? AND slot_number=? FOR UPDATE',[(int)$id,$slot])->getRowArray();
                if($lock && $lock['expires_at']>date('Y-m-d H:i:s') && (int)$lock['locked_by_user_id']!==$uid) { $db->transRollback(); return $this->fail('One or more slots are held by another player.',409); }
                if($lock) $db->table('tournament_slot_locks')->where('id',$lock['id'])->update(['locked_by_user_id'=>$uid,'expires_at'=>$expires]);
                else $db->table('tournament_slot_locks')->insert(['tournament_id'=>(int)$id,'slot_number'=>$slot,'locked_by_user_id'=>$uid,'expires_at'=>$expires]);
            }
            if($db->transStatus()===false) throw new \RuntimeException('Slot hold transaction failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'slots'=>$slots,'expires_at'=>$expires]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Slot hold failed: '.$e->getMessage());
            return $this->failServerError('Could not hold tournament slots.');
        }
    }

    public function releaseSlots($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        db_connect()->table('tournament_slot_locks')->where('tournament_id',(int)$id)->where('locked_by_user_id',$uid)->delete();
        return $this->respond(['success'=>true]);
    }

    public function checkIn($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db=db_connect();
        $t=$db->table('tournaments')->where('id',(int)$id)->get()->getRowArray();
        if(!$t) return $this->failNotFound('Tournament not found.');
        if(!in_array($t['status'],['upcoming','registration_open','live','full'],true)) return $this->fail('Tournament is not accepting check-ins.',409);
        $now=time();
        $opens=$t['check_in_opens_at']?strtotime($t['check_in_opens_at']):($t['start_time']?strtotime($t['start_time'])-15*60:0);
        $closes=$t['check_in_closes_at']?strtotime($t['check_in_closes_at']):($t['start_time']?strtotime($t['start_time'])+5*60:0);
        if(!$opens || $now<$opens || $now>$closes) return $this->fail('Check-in is not open at this time.',409);
        $registration=$db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',$uid)->get()->getRowArray();
        if(!$registration) return $this->failForbidden('Register for this tournament before checking in.');
        if($registration['status']==='checked_in') return $this->respond(['success'=>true,'already_checked_in'=>true]);
        if($registration['status']!=='registered') return $this->fail('This registration cannot be checked in.',409);
        $db->table('tournament_registrations')->where('id',$registration['id'])->update(['status'=>'checked_in','checked_in_at'=>date('Y-m-d H:i:s')]);
        return $this->respond(['success'=>true,'checked_in'=>true]);
    }

    public function book($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $data=$this->request->getJSON(true)??[];
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if(strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Idempotency-Key header (8-100 characters) is required.');
        $slots=is_array($data['slot_numbers']??null)?array_map('intval',$data['slot_numbers']):[(int)($data['slot_number']??0)];
        $slots=array_values($slots);
        if(!$slots || count($slots)>30 || count(array_unique($slots))!==count($slots) || min($slots)<1) return $this->failValidationErrors('Select 1 to 30 unique valid tournament slots.');
        $names=is_array($data['in_game_names']??null)?array_map(fn($v)=>trim((string)$v),$data['in_game_names']):[];
        if($names && (count($names)!==count($slots) || array_filter($names,fn($v)=>strlen($v)<2 || strlen($v)>40))) return $this->failValidationErrors('Enter an in-game name for every selected slot.');
        $db=db_connect();
        $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['operation']!=='tournament_book') return $this->fail('Idempotency key was already used for another operation.',409);
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        if($old) return $this->fail('This booking request is already being processed. Retry with the same key.',409);

        $db->transBegin();
        try {
            $t=$db->query('SELECT * FROM tournaments WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            // Serialize same-tournament retries on the tournament row, then
            // re-read the idempotency record after any concurrent request commits.
            $replayed=$db->query('SELECT operation,response_json FROM idempotency_keys WHERE user_id=? AND idempotency_key=? FOR UPDATE',[$uid,$key])->getRowArray();
            if($replayed) {
                $db->transRollback();
                if($replayed['operation']!=='tournament_book') return $this->fail('Idempotency key was already used for another operation.',409);
                if($replayed['response_json']) return $this->respond(json_decode($replayed['response_json'],true));
                return $this->fail('This booking request is already being processed. Retry with the same key.',409);
            }
            if(!$t || !in_array($t['status'],['upcoming','registration_open','live'],true)) { $db->transRollback(); return $this->fail('Tournament is not accepting registrations.',409); }
            $capacity=(int)$t['max_participants'];
            if($capacity<1 || max($slots)>$capacity || ((int)$t['registered_count']+count($slots))>$capacity) { $db->transRollback(); return $this->fail('One or more selected slots are outside capacity or the tournament is full.',409); }
            $profile=$db->table('player_profiles')->where('user_id',$uid)->get()->getRowArray();
            if(!$profile) { $db->transRollback(); return $this->fail('Player profile is not initialized.',409); }
            if(($profile['status']??'active')!=='active') { $db->transRollback(); return $this->failForbidden('Player account is not active.'); }
            if($db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',$uid)->countAllResults()>0) { $db->transRollback(); return $this->fail('You have already joined this tournament.',409); }
            $placeholders=implode(',',array_fill(0,count($slots),'?'));
            $params=array_merge([(int)$id],$slots);
            $occupied=$db->query("SELECT slot_number FROM tournament_registration_slots WHERE tournament_id=? AND slot_number IN ($placeholders) FOR UPDATE",$params)->getResultArray();
            $reserved=$db->query("SELECT slot_number FROM tournament_reserved_slots WHERE tournament_id=? AND slot_number IN ($placeholders) FOR UPDATE",$params)->getResultArray();
            if($occupied || $reserved) { $db->transRollback(); return $this->fail('One or more selected slots have already been booked.',409); }
            $lockRows=$db->query("SELECT slot_number,locked_by_user_id,expires_at FROM tournament_slot_locks WHERE tournament_id=? AND slot_number IN ($placeholders) AND expires_at>? FOR UPDATE",array_merge([(int)$id],$slots,[date('Y-m-d H:i:s')]))->getResultArray();
            foreach($lockRows as $lock) if((int)$lock['locked_by_user_id']!==$uid) { $db->transRollback(); return $this->fail('One or more selected slots are temporarily held by another player.',409); }

            $isSundaySpecial=(int)($t['is_sunday_special']??0)===1;
            $feePerSlot=$isSundaySpecial?100:(int)$t['entry_fee_paise'];
            $totalFee=$feePerSlot*count($slots); $originalFee=$totalFee; $discount=0; $coupon=null;
            $coinPerSlot=$isSundaySpecial?(int)($t['entry_coins']??0):0;
            $totalCoins=$coinPerSlot*count($slots);
            $hasGamingMoney=$originalFee>0 || $totalCoins>0
                || (int)$t['prize_pool_paise']>0
                || (int)$t['per_kill_amount_paise']>0;
            if(!\App\Libraries\MoneyFeaturePolicy::isEnabled() && $hasGamingMoney) {
                $db->transRollback();
                return $this->fail('Money-entry, coin-stake and cash-prize tournaments are unavailable in this market.',403);
            }
            if($isSundaySpecial && $totalCoins<1) { $db->transRollback(); return $this->fail('Sunday Special coin entry cost is not configured.',409); }
            if(!empty($data['coupon_code'])) {
                if($isSundaySpecial) { $db->transRollback(); return $this->failValidationErrors('Arena Pass coupons cannot be used for Sunday Special entries.'); }
                if($totalFee<1) { $db->transRollback(); return $this->failValidationErrors('Coupons can only be applied to paid entries.'); }
                $coupon=$db->query('SELECT * FROM pass_coupons WHERE code=? AND player_id=? FOR UPDATE',[(string)$data['coupon_code'],(int)$profile['id']])->getRowArray();
                if(!$coupon || $coupon['status']!=='available' || ($coupon['expires_at'] && $coupon['expires_at']<date('Y-m-d H:i:s'))) { $db->transRollback(); return $this->fail('Coupon is invalid, expired or already used.',409); }
                $discount=min($totalFee,(int)$coupon['value_paise']);
            }
            $payableFee=$totalFee-$discount;
            if($originalFee>0 && $this->request->getHeaderLine('X-Arena-Email-Verified')!=='true') { $db->transRollback(); return $this->fail('Verify your email before entering a paid tournament.',403); }
            if($originalFee>0 && !\App\Libraries\MoneyFeaturePolicy::isEnabled()) { $db->transRollback(); return $this->fail('Paid entry is disabled pending legal and payment-provider approval.',403); }
            $mode=$t['mode_id'] ? $db->table('game_modes')->where('id',$t['mode_id'])->get()->getRowArray() : null;
            $teamSize=max(1,(int)($mode['team_size']??1));
            $labels=['A','B','C','D'];
            if(!$names) $names=array_fill(0,count($slots),(string)$profile['username']);

            $db->table('idempotency_keys')->insert(['user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'tournament_book']);
            $useBonus=0; $useDeposit=0; $useWinnings=0; $wallet=null;
            if($payableFee>0) {
                $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
                if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Wallet is unavailable.',409); }
                $economy=$db->query('SELECT max_bonus_percent_per_entry FROM economy_settings WHERE id=1')->getRowArray();
                $bonusPercent=max(0,min(100,(float)($economy['max_bonus_percent_per_entry']??0)));
                $bonusCap=(int)floor($payableFee*$bonusPercent/100);
                $useBonus=min((int)$wallet['bonus_paise'],$bonusCap,$payableFee);
                $remaining=$payableFee-$useBonus;
                $useDeposit=min((int)$wallet['deposit_paise'],$remaining); $remaining-=$useDeposit;
                $useWinnings=min((int)$wallet['winnings_paise'],$remaining); $remaining-=$useWinnings;
                if($remaining>0) { $db->transRollback(); return $this->fail('Insufficient spendable wallet balance.',409); }
                $newDeposit=(int)$wallet['deposit_paise']-$useDeposit;
                $newWinnings=(int)$wallet['winnings_paise']-$useWinnings;
                $newBonus=(int)$wallet['bonus_paise']-$useBonus;
                $totalBalance=$newDeposit+$newWinnings+$newBonus;
                $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings,'bonus_paise'=>$newBonus]);
            }
            if($totalCoins>0) {
                $coinBalance=(int)($db->query('SELECT COALESCE(SUM(amount),0) AS balance FROM coin_transactions WHERE player_id=? AND (expires_at IS NULL OR expires_at>NOW())',[(int)$profile['id']])->getRowArray()['balance']??0);
                if($coinBalance<$totalCoins) { $db->transRollback(); return $this->fail('Insufficient coins for this Sunday Special entry.',409); }
                $passLimit=$db->query("SELECT p.sunday_special_join_cap FROM arena_pass_subscriptions s JOIN arena_pass_plans p ON p.id=s.plan_id WHERE s.player_id=? AND s.status='active' AND s.current_period_end>NOW() ORDER BY s.id DESC LIMIT 1",[(int)$profile['id']])->getRowArray();
                $joinCap=(int)($passLimit['sunday_special_join_cap']??0);
                if($joinCap>0) {
                    $joinedToday=(int)$db->table('tournament_registrations r')->join('tournaments t','t.id=r.tournament_id')->where('r.user_id',$uid)->where('t.is_sunday_special',1)->where('r.registered_at >=',date('Y-m-d 00:00:00'))->whereNotIn('r.status',['cancelled','refunded','disqualified'])->countAllResults();
                    if($joinedToday >= $joinCap) { $db->transRollback(); return $this->fail('Your Arena Pass daily Sunday Special join limit has been reached.',429); }
                }
            }
            $db->table('tournament_registrations')->insert([
                'tournament_id'=>(int)$id,'user_id'=>$uid,'status'=>'registered','team_name'=>trim((string)($data['team_name']??''))?:null,
                'entry_fee_paise'=>$payableFee,'entry_original_fee_paise'=>$originalFee,'entry_discount_paise'=>$discount,'pass_coupon_id'=>$coupon['id']??null,
                'entry_deposit_paise'=>$useDeposit,'entry_winnings_paise'=>$useWinnings,'entry_bonus_paise'=>$useBonus,
                'slot_count'=>count($slots),'booked_by_user_id'=>$uid,'entry_coins_spent'=>$totalCoins,
            ]);
            $registrationId=(int)$db->insertID();
            foreach($slots as $index=>$slot) {
                $teamIndex=$teamSize>1?(int)(floor(($slot-1)/$teamSize)+1):null;
                $offset=($slot-1)%$teamSize;
                $teamSlot=$teamSize>1?($labels[$offset]??(string)($offset+1)):null;
                $db->table('tournament_registration_slots')->insert([
                    'tournament_id'=>(int)$id,'registration_id'=>$registrationId,'slot_number'=>$slot,
                    'in_game_name'=>$names[$index],'team_index'=>$teamIndex,'team_slot'=>$teamSlot,
                ]);
            }
            if($coupon) {
                $db->table('pass_coupons')->where('id',$coupon['id'])->update(['status'=>'used','used_at'=>date('Y-m-d H:i:s'),'used_tournament_id'=>(int)$id]);
                $db->table('coupon_redemptions')->insert(['coupon_id'=>$coupon['id'],'player_id'=>$profile['id'],'tournament_id'=>(int)$id,'discount_paise'=>$discount]);
            }
            if($totalCoins>0) {
                $db->table('coin_transactions')->insert(['player_id'=>(int)$profile['id'],'type'=>'tournament_entry','amount'=>-$totalCoins,'reference_note'=>'Sunday Special entry: '.$t['title'],'tournament_id'=>(int)$id]);
            }
            if($payableFee>0) {
                $db->table('wallet_ledger')->insert([
                    'wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'tournament_entry',
                    'amount_paise'=>-$payableFee,'balance_after_paise'=>$totalBalance,
                    'deposit_delta_paise'=>-$useDeposit,'winnings_delta_paise'=>-$useWinnings,'bonus_delta_paise'=>-$useBonus,
                    'reference_type'=>'tournament_registration','reference_id'=>$registrationId,
                    'idempotency_key'=>'te:'.hash('sha256',$key),'description'=>'Tournament entry fee for '.count($slots).' slot(s)',
                ]);
            }
            $db->table('tournament_slot_locks')->where('tournament_id',(int)$id)->whereIn('slot_number',$slots)->where('locked_by_user_id',$uid)->delete();
            $db->table('tournaments')->where('id',(int)$id)->set('registered_count','registered_count+'.count($slots),false)->update();
            $payload=['success'=>true,'registration'=>['id'=>$registrationId,'tournament_id'=>(int)$id,'user_id'=>$uid,'slot_numbers'=>$slots,'entry_fee_paise'=>$payableFee,'original_fee_paise'=>$originalFee,'discount_paise'=>$discount,'status'=>'registered']];
            $db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->update(['response_json'=>json_encode($payload)]);
            if($db->transStatus()===false) throw new \RuntimeException('Transaction failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Tournament booking failed: '.$e->getMessage());
            return $this->failServerError('Could not complete tournament booking.');
        }
    }
    public function publicRegistrations($id)
    {
        $db=db_connect();
        if(!$db->table('tournaments')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Tournament not found.');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        $canSeeEmail=$role==='admin';
        if($role==='staff') {
            $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
            $canSeeEmail=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0
                && $db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','tournament')->countAllResults()>0;
        }
        $builder=$db->table('tournament_registrations r')
            ->select('r.id,r.tournament_id,r.user_id,p.id AS player_id,r.status,r.team_name,r.registered_at,p.username,p.avatar_url')
            ->join('player_profiles p','p.user_id=r.user_id','left')
            ->where('r.tournament_id',(int)$id)
            ->whereNotIn('r.status',['cancelled','refunded','disqualified'])
            ->orderBy('r.registered_at','ASC');
        if($canSeeEmail) $builder->select('u.email')->join('users u','u.id=r.user_id');
        $rows=$builder->get()->getResultArray();

        $registrationIds=array_map('intval',array_column($rows,'id'));
        $slotsByRegistration=[];
        if($registrationIds) {
            $slotRows=$db->table('tournament_registration_slots')
                ->whereIn('registration_id',$registrationIds)
                ->orderBy('slot_number','ASC')
                ->get()->getResultArray();
            foreach($slotRows as $slot) {
                $slotsByRegistration[(int)$slot['registration_id']][]=$slot;
            }
        }
        foreach($rows as &$row) $row['slots']=$slotsByRegistration[(int)$row['id']]??[];
        unset($row);
        return $this->respond(['registrations'=>$rows]);
    }

    public function registrations($id)
    {
        if(!$this->canManageTournament()) return $this->failForbidden('Tournament management permission required.');
        $db=db_connect();
        $rows=$db->table('tournament_registrations r')->select('r.*,u.email,p.id AS player_id,p.username,p.avatar_url')
            ->join('users u','u.id=r.user_id')->join('player_profiles p','p.user_id=u.id','left')
            ->where('r.tournament_id',(int)$id)->orderBy('r.registered_at','ASC')->get()->getResultArray();

        $registrationIds=array_map('intval',array_column($rows,'id'));
        $slotsByRegistration=[];
        if($registrationIds) {
            $slotRows=$db->table('tournament_registration_slots')
                ->whereIn('registration_id',$registrationIds)
                ->orderBy('slot_number','ASC')
                ->get()->getResultArray();
            foreach($slotRows as $slot) {
                $slotsByRegistration[(int)$slot['registration_id']][]=$slot;
            }
        }
        foreach($rows as &$row) $row['slots']=$slotsByRegistration[(int)$row['id']]??[];
        unset($row);
        return $this->respond(['registrations'=>$rows]);
    }

    public function myRegistration($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $db=db_connect();
        $row=$db->table('tournament_registrations')->where('tournament_id',(int)$id)->where('user_id',$uid)->get()->getRowArray();
        if(!$row) return $this->failNotFound('You are not registered for this tournament.');
        $profile=$db->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        $row['player_id']=(int)($profile['id']??0);
        $row['slots']=$db->table('tournament_registration_slots')->where('registration_id',$row['id'])->orderBy('slot_number')->get()->getResultArray();
        return $this->respond(['registration'=>$row]);
    }

    public function matchResults($matchId)
    {
        $db=db_connect();
        $match=$db->table('matches')->where('id',(int)$matchId)->get()->getRowArray();
        if(!$match) return $this->failNotFound('Match not found.');
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        $registered=$db->table('tournament_registrations')->where('tournament_id',$match['tournament_id'])->where('user_id',$uid)->countAllResults()>0;
        if(!$this->canManageTournament() && !$registered) return $this->failForbidden('Match results are available to registered players.');
        $rows=$db->table('match_results r')->select('r.*,p.username,p.avatar_url')->join('player_profiles p','p.user_id=r.user_id','left')->where('r.match_id',(int)$matchId)->orderBy('r.rank_position')->get()->getResultArray();
        return $this->respond(['results'=>$rows]);
    }

    public function freeSlot($id,$slotNumber)
    {
        $db=db_connect();
        $db->transBegin();
        try {
            $slot=$db->query('SELECT * FROM tournament_registration_slots WHERE tournament_id=? AND slot_number=? FOR UPDATE',[(int)$id,(int)$slotNumber])->getRowArray();
            if(!$slot) { $db->transRollback(); return $this->failNotFound('Booked slot not found.'); }
            $registrationId=(int)$slot['registration_id'];
            $db->table('tournament_registration_slots')->where('id',(int)$slot['id'])->delete();
            $remaining=$db->table('tournament_registration_slots')->where('registration_id',$registrationId)->countAllResults();
            if($remaining===0) $db->table('tournament_registrations')->where('id',$registrationId)->delete();
            if($db->transStatus()===false) throw new \RuntimeException('Could not free tournament slot');
            $db->transCommit();
            return $this->respond(['success'=>true,'tournament_id'=>(int)$id,'slot_number'=>(int)$slotNumber,'registration_removed'=>$remaining===0,'refund_issued'=>false]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Admin slot release failed: '.$e->getMessage());
            return $this->failServerError('Could not free tournament slot.');
        }
    }

    public function reserveAllSlots($id)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if(!in_array($role,['admin','staff'],true)) return $this->failForbidden('Tournament management permission required.');
        $d=$this->request->getJSON(true)??[]; $db=db_connect(); $db->transBegin();
        try {
            $t=$db->query('SELECT * FROM tournaments WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$t || !in_array($t['status'],['upcoming','registration_open'],true)) { $db->transRollback(); return $this->fail('Only upcoming tournaments can have slots reserved.',409); }
            $slots=isset($d['slot_numbers'])?array_values(array_unique(array_map('intval',(array)$d['slot_numbers']))):range(1,(int)$t['max_participants']);
            if(!$slots || count($slots)>1000 || min($slots)<1 || max($slots)>(int)$t['max_participants']) { $db->transRollback(); return $this->failValidationErrors('Invalid reserved slot range.'); }
            $ph=implode(',',array_fill(0,count($slots),'?')); $params=array_merge([(int)$id],$slots);
            $booked=$db->query("SELECT slot_number FROM tournament_registration_slots WHERE tournament_id=? AND slot_number IN ($ph) FOR UPDATE",$params)->getResultArray();
            $locked=$db->query("SELECT slot_number FROM tournament_slot_locks WHERE tournament_id=? AND slot_number IN ($ph) AND expires_at>? FOR UPDATE",array_merge($params,[date('Y-m-d H:i:s')]))->getResultArray();
            if($booked || $locked) { $db->transRollback(); return $this->fail('Some requested slots are already booked or temporarily held.',409); }
            $existing=$db->query("SELECT slot_number FROM tournament_reserved_slots WHERE tournament_id=? AND slot_number IN ($ph) FOR UPDATE",$params)->getResultArray();
            $existingNumbers=array_map('intval',array_column($existing,'slot_number'));
            $created=0;
            foreach($slots as $slot) {
                if(in_array($slot,$existingNumbers,true)) continue;
                $db->table('tournament_reserved_slots')->insert(['tournament_id'=>(int)$id,'slot_number'=>$slot,'reserved_by_user_id'=>$uid,'team_index'=>isset($d['team_index'])?(int)$d['team_index']:null,'team_slot'=>isset($d['team_slot'])?substr((string)$d['team_slot'],0,8):null,'reason'=>substr(trim((string)($d['reason']??'Admin reserved')),0,255)]);
                $created++;
            }
            if($db->transStatus()===false) throw new \RuntimeException('Could not reserve tournament slots');
            $db->transCommit();
            return $this->respond(['success'=>true,'reserved'=>$created,'slot_numbers'=>$slots]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Tournament slot reservation failed: '.$e->getMessage());
            return $this->failServerError('Could not reserve tournament slots.');
        }
    }

    public function releaseReservedSlots($id)
    {
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if(!in_array($role,['admin','staff'],true)) return $this->failForbidden('Tournament management permission required.');
        $d=$this->request->getJSON(true)??[]; $builder=db_connect()->table('tournament_reserved_slots')->where('tournament_id',(int)$id);
        if(!empty($d['slot_numbers'])) $builder->whereIn('slot_number',array_map('intval',(array)$d['slot_numbers']));
        $builder->delete();
        return $this->respond(['success'=>true]);
    }

    public function delete($id = null)
    {
        $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role!=='admin') return $this->failForbidden('Administrator access required.');
        $db=db_connect(); $t=$db->table('tournaments')->where('id',(int)$id)->get()->getRowArray();
        if(!$t) return $this->failNotFound('Tournament not found.');
        $count=$db->table('tournament_registrations')->where('tournament_id',(int)$id)->countAllResults();
        if($count>0) return $this->fail('A tournament with registrations cannot be deleted. Cancel it through the refund workflow instead.',409);
        if(in_array($t['status'],['live','completed'],true)) return $this->fail('Live or completed tournaments cannot be deleted.',409);
        $db->table('tournaments')->where('id',(int)$id)->delete();
        return $this->respond(['success'=>true]);
    }


}
