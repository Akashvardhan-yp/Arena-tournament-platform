<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class ArenaPass extends ResourceController
{
    protected $format='json';
    private function playerId(int $uid): int
    {
        $r=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($r['id']??0);
    }
    public function plans()
    {
        $db=db_connect(); $plans=$db->table('arena_pass_plans')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        foreach($plans as &$plan) $plan['durations']=$db->table('arena_pass_plan_durations')->where('plan_id',$plan['id'])->where('is_active',1)->orderBy('duration_months')->get()->getResultArray();
        return $this->respond(['plans'=>$plans]);
    }
    public function perks()
    {
        $planId=(int)($this->request->getGet('plan_id')??0); $db=db_connect();
        $builder=$db->table('arena_pass_perks')->where('is_active',1)->groupStart()->where('plan_id',null)->orWhere('plan_id',$planId)->groupEnd()->orderBy('sort_order');
        return $this->respond(['perks'=>$builder->get()->getResultArray()]);
    }
    public function deals()
    {
        $now=date('Y-m-d H:i:s');
        $rows=db_connect()->table('arena_pass_partner_deals d')->select('d.*,p.name AS partner_name,p.logo_url')->join('partners p','p.id=d.partner_id')->where('d.is_active',1)->groupStart()->where('d.starts_at',null)->orWhere('d.starts_at <=',$now)->groupEnd()->groupStart()->where('d.ends_at',null)->orWhere('d.ends_at >=',$now)->groupEnd()->orderBy('d.id','DESC')->get()->getResultArray();
        return $this->respond(['deals'=>$rows]);
    }

    public function status()
    {
        $pid=$this->playerId((int)$this->request->getHeaderLine('X-Arena-Authenticated-User'));
        $row=db_connect()->table('arena_pass_subscriptions s')->select('s.*,p.name AS plan_name,p.discount_percent,p.discount_cap_paise,p.early_access_minutes')->join('arena_pass_plans p','p.id=s.plan_id')->where('s.player_id',$pid)->where('s.status','active')->orderBy('s.id','DESC')->get()->getRowArray();
        return $this->respond(['subscription'=>$row]);
    }
    public function coupons()
    {
        $pid=$this->playerId((int)$this->request->getHeaderLine('X-Arena-Authenticated-User'));
        $rows=db_connect()->table('pass_coupons')->where('player_id',$pid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['coupons'=>$rows]);
    }
    public function claimMilestoneReward()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid=$this->playerId($uid);
        if(!$pid) return $this->failNotFound('Player profile not found.');
        $db=db_connect();
        $profile=$db->table('player_profiles')->where('id',$pid)->get()->getRowArray();
        $sub=$db->query("SELECT s.*,p.monthly_coupon_value_paise FROM arena_pass_subscriptions s JOIN arena_pass_plans p ON p.id=s.plan_id WHERE s.player_id=? AND s.status='active' AND s.current_period_end>NOW() ORDER BY s.id DESC LIMIT 1",[$pid])->getRowArray();
        if(!$sub) return $this->fail('An active Arena Pass subscription is required.',403);
        $today=date('Y-m-d'); $year=(int)date('Y'); $eligible=[];
        if(!empty($profile['birthday']) && date('m-d',strtotime($profile['birthday']))===date('m-d')) $eligible[]='birthday';
        if(date('m-d',strtotime($sub['started_at']))===date('m-d')) $eligible[]='anniversary';
        if(!$eligible) return $this->respond(['success'=>true,'issued'=>[],'message'=>'No birthday or subscription anniversary reward is due today.']);
        $db->transBegin();
        try {
            $issued=[];
            foreach($eligible as $milestone) {
                $db->query('INSERT IGNORE INTO arena_pass_milestone_claims (player_id,subscription_id,milestone_type,reward_year) VALUES (?,?,?,?)',[$pid,(int)$sub['id'],$milestone,$year]);
                if($db->affectedRows()!==1) continue;
                $prefix=$milestone==='birthday'?'BDAY':'ANNIV';
                $code='AL-'.$prefix.'-'.strtoupper(bin2hex(random_bytes(5)));
                $expires=date('Y-m-d H:i:s',time()+14*86400);
                $db->table('pass_coupons')->insert(['player_id'=>$pid,'subscription_id'=>(int)$sub['id'],'code'=>$code,'value_paise'=>(int)$sub['monthly_coupon_value_paise'],'status'=>'available','expires_at'=>$expires]);
                $couponId=(int)$db->insertID();
                $db->table('arena_pass_milestone_claims')->where('player_id',$pid)->where('milestone_type',$milestone)->where('reward_year',$year)->update(['coupon_id'=>$couponId]);
                $issued[]=['type'=>$milestone,'coupon_id'=>$couponId,'code'=>$code,'value_paise'=>(int)$sub['monthly_coupon_value_paise'],'expires_at'=>$expires];
            }
            if($db->transStatus()===false) throw new \RuntimeException('Arena Pass milestone claim failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'issued'=>$issued]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Arena Pass milestone reward failed: '.$e->getMessage());
            return $this->failServerError('Could not claim Arena Pass milestone reward.');
        }
    }

    public function subscribe()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true' || !\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Verified email and live-money approval are required for Arena Pass purchase.',403);
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[]; $planId=(int)($d['plan_id']??0); $months=max(1,min(12,(int)($d['duration_months']??1)));
        $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if($planId<1 || strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Plan and Idempotency-Key are required.');
        $db=db_connect(); $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        $plan=$db->table('arena_pass_plans')->where('id',$planId)->where('is_active',1)->get()->getRowArray();
        if(!$plan) return $this->failNotFound('Arena Pass plan not found.');
        $duration=$db->table('arena_pass_plan_durations')->where('plan_id',$planId)->where('duration_months',$months)->where('is_active',1)->get()->getRowArray();
        $price=(int)($duration['price_paise']??($months==1?$plan['price_paise']:0));
        if($price<1) return $this->failValidationErrors('Selected subscription duration is not configured.');
        $db->transBegin();
        try {
            if($db->table('arena_pass_subscriptions')->where('player_id',$pid)->where('status','active')->countAllResults()>0) { $db->transRollback(); return $this->fail('An active Arena Pass subscription already exists.',409); }
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Wallet unavailable.',409); }
            $spendable=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise'];
            if($spendable<$price) { $db->transRollback(); return $this->fail('Insufficient spendable wallet balance.',409); }
            $deposit=min((int)$wallet['deposit_paise'],$price); $winnings=$price-$deposit;
            $newDeposit=(int)$wallet['deposit_paise']-$deposit; $newWinnings=(int)$wallet['winnings_paise']-$winnings;
            $total=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
            $end=(new \DateTimeImmutable())->modify('+'.$months.' months')->format('Y-m-d H:i:s');
            $db->table('arena_pass_subscriptions')->insert(['player_id'=>$pid,'plan_id'=>$planId,'status'=>'active','current_period_end'=>$end,'streak_months'=>$months]);
            $subscriptionId=(int)$db->insertID();
            $count=max(0,min(24,(int)$plan['monthly_coupon_count']*$months));
            for($i=0;$i<$count;$i++) {
                $code='AL'.strtoupper(bin2hex(random_bytes(6)));
                $db->table('pass_coupons')->insert(['player_id'=>$pid,'subscription_id'=>$subscriptionId,'code'=>$code,'value_paise'=>(int)$plan['monthly_coupon_value_paise'],'status'=>'available','expires_at'=>$end]);
            }
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'shop_purchase','amount_paise'=>-$price,'balance_after_paise'=>$total,'deposit_delta_paise'=>-$deposit,'winnings_delta_paise'=>-$winnings,'bonus_delta_paise'=>0,'reference_type'=>'arena_pass_subscription','reference_id'=>$subscriptionId,'idempotency_key'=>'ap:'.hash('sha256',$key),'description'=>'Arena Pass subscription purchase']);
            $payload=['success'=>true,'subscription_id'=>$subscriptionId,'current_period_end'=>$end,'coupons_issued'=>$count];
            $db->table('idempotency_keys')->insert(['user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'arena_pass_subscribe','response_json'=>json_encode($payload)]);
            if($db->transStatus()===false) throw new \RuntimeException('Arena Pass purchase failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Arena Pass purchase failed: '.$e->getMessage());
            return $this->failServerError('Could not purchase Arena Pass.');
        }
    }
    public function cancelAtPeriodEnd()
    {
        $pid=$this->playerId((int)$this->request->getHeaderLine('X-Arena-Authenticated-User'));
        $db=db_connect(); $sub=$db->table('arena_pass_subscriptions')->where('player_id',$pid)->where('status','active')->get()->getRowArray();
        if(!$sub) return $this->failNotFound('Active subscription not found.');
        $db->table('arena_pass_subscriptions')->where('id',$sub['id'])->update(['cancel_at_period_end'=>1]);
        return $this->respond(['success'=>true,'cancel_at_period_end'=>true,'access_until'=>$sub['current_period_end']]);
    }
    public function useDiscountedEntry()
    {
        if ($this->request->getHeaderLine('X-Arena-Email-Verified') !== 'true' || !\App\Libraries\MoneyFeaturePolicy::isEnabled()) {
            return $this->fail('Arena Pass entry discounts are disabled until the live-money release gate is approved.', 403);
        }
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $d = $this->request->getJSON(true) ?? [];
        $subscriptionId = (int)($d['subscription_id'] ?? 0);
        $tournamentId = (int)($d['tournament_id'] ?? 0);
        $registrationId = (int)($d['registration_id'] ?? 0);
        if ($subscriptionId < 1 || $tournamentId < 1 || $registrationId < 1) {
            return $this->failValidationErrors('Subscription, tournament and registration IDs are required.');
        }

        $db = db_connect();
        $db->transBegin();
        try {
            $profile = $db->table('player_profiles')->where('user_id', $uid)->get()->getRowArray();
            if (!$profile || ($profile['status'] ?? 'active') !== 'active') {
                $db->transRollback();
                return $this->failForbidden('An active player profile is required.');
            }
            $registration = $db->query(
                'SELECT * FROM tournament_registrations WHERE id=? AND tournament_id=? AND user_id=? FOR UPDATE',
                [$registrationId, $tournamentId, $uid]
            )->getRowArray();
            if (!$registration) {
                $db->transRollback();
                return $this->failNotFound('Tournament registration not found for this player.');
            }
            $usedForRegistration = $db->table('arena_pass_discounted_entries')
                ->where('registration_id', $registrationId)->get()->getRowArray();
            if ($usedForRegistration) {
                $db->transCommit();
                return $this->respond(['success'=>true,'already_applied'=>true,'discount_paise'=>(int)$usedForRegistration['discount_paise']]);
            }

            $subscription = $db->query(
                'SELECT s.*,p.discounted_entries_per_month,p.discount_percent,p.discount_cap_paise
                 FROM arena_pass_subscriptions s
                 JOIN arena_pass_plans p ON p.id=s.plan_id
                 WHERE s.id=? AND s.player_id=? AND s.status=? AND s.current_period_end>=NOW() FOR UPDATE',
                [$subscriptionId, (int)$profile['id'], 'active']
            )->getRowArray();
            if (!$subscription) {
                $db->transRollback();
                return $this->fail('An active Arena Pass subscription for this player is required.', 409);
            }
            $allowance = max(0, (int)$subscription['discounted_entries_per_month']);
            if ($allowance < 1) {
                $db->transRollback();
                return $this->fail('This Arena Pass plan has no discounted tournament entries.', 409);
            }
            $monthStart = date('Y-m-01 00:00:00');
            $used = (int)$db->table('arena_pass_discounted_entries')
                ->where('subscription_id', $subscriptionId)->where('used_at >=', $monthStart)->countAllResults();
            if ($used >= $allowance) {
                $db->transRollback();
                return $this->fail('This month’s Arena Pass discounted-entry allowance has been used.', 409);
            }

            $currentFee = (int)$registration['entry_fee_paise'];
            if ($currentFee < 1) {
                $db->transRollback();
                return $this->fail('Only paid tournament registrations can use a discounted entry.', 409);
            }
            $discountPercent = max(0.0, min(100.0, (float)$subscription['discount_percent']));
            $discountCap = max(0, (int)$subscription['discount_cap_paise']);
            $discount = min($currentFee, $discountCap, (int)floor($currentFee * $discountPercent / 100));
            if ($discount < 1) {
                $db->transRollback();
                return $this->fail('This Arena Pass plan does not provide a discount for this entry.', 409);
            }

            $wallet = $db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE', [$uid])->getRowArray();
            if (!$wallet || $wallet['status'] !== 'active') {
                $db->transRollback();
                return $this->fail('Wallet is unavailable for the entry discount refund.', 409);
            }
            // Reverse the original spend order: bonus first, then deposit, then winnings.
            $refundBonus = min((int)$registration['entry_bonus_paise'], $discount);
            $remaining = $discount - $refundBonus;
            $refundDeposit = min((int)$registration['entry_deposit_paise'], $remaining);
            $remaining -= $refundDeposit;
            $refundWinnings = min((int)$registration['entry_winnings_paise'], $remaining);
            $remaining -= $refundWinnings;
            if ($remaining > 0) {
                throw new \RuntimeException('Discount exceeds the registration’s recorded wallet payment buckets.');
            }

            $newDeposit = (int)$wallet['deposit_paise'] + $refundDeposit;
            $newWinnings = (int)$wallet['winnings_paise'] + $refundWinnings;
            $newBonus = (int)$wallet['bonus_paise'] + $refundBonus;
            $balanceAfter = $newDeposit + $newWinnings + $newBonus;
            $db->table('wallet_accounts')->where('id', $wallet['id'])->update([
                'deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings,'bonus_paise'=>$newBonus,
            ]);
            $db->table('tournament_registrations')->where('id', $registrationId)->update([
                'entry_fee_paise'=>$currentFee-$discount,
                'entry_discount_paise'=>(int)$registration['entry_discount_paise']+$discount,
                'entry_bonus_paise'=>(int)$registration['entry_bonus_paise']-$refundBonus,
                'entry_deposit_paise'=>(int)$registration['entry_deposit_paise']-$refundDeposit,
                'entry_winnings_paise'=>(int)$registration['entry_winnings_paise']-$refundWinnings,
            ]);
            $db->table('arena_pass_discounted_entries')->insert([
                'registration_id'=>$registrationId,'player_id'=>(int)$profile['id'],
                'subscription_id'=>$subscriptionId,'tournament_id'=>$tournamentId,
                'discount_paise'=>$discount,'used_at'=>date('Y-m-d H:i:s'),
            ]);
            $db->table('wallet_ledger')->insert([
                'wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'arena_pass_discount',
                'amount_paise'=>$discount,'balance_after_paise'=>$balanceAfter,
                'deposit_delta_paise'=>$refundDeposit,'winnings_delta_paise'=>$refundWinnings,
                'bonus_delta_paise'=>$refundBonus,'reference_type'=>'arena_pass_discounted_entry',
                'reference_id'=>$registrationId,'idempotency_key'=>'ap-discount:'.$registrationId,
                'description'=>'Arena Pass monthly discounted tournament entry',
            ]);
            $db->table('notifications')->insert([
                'player_id'=>(int)$profile['id'],'title'=>'Arena Pass entry discount applied',
                'message'=>'₹'.number_format($discount/100,2).' has been returned to your wallet.',
                'type'=>'success',
            ]);
            if ($db->transStatus() === false) throw new \RuntimeException('Arena Pass discount transaction failed.');
            $db->transCommit();
            return $this->respond(['success'=>true,'discount_paise'=>$discount,'remaining_monthly_allowance'=>$allowance-$used-1]);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error','Arena Pass discounted entry failed: '.$e->getMessage());
            return $this->failServerError('Could not apply the Arena Pass entry discount.');
        }
    }


}
