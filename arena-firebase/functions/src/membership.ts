import { randomBytes } from 'crypto';
import { onCall } from 'firebase-functions/v2/https';
import { db, HttpsError, now, newId, round2, getEconomy, requireAuth, myPlayer, walletRef, readBuckets } from './common';

const couponCode = (prefix: string) => `${prefix}-${randomBytes(5).toString('hex').toUpperCase()}`;
const addMonths = (start: Date, months: number) => {
  const result = new Date(start);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
};

export const subscribeArenaPass = onCall(async req => {
  const { email } = requireAuth(req);
  const player = await myPlayer(email);
  const planId = Number(req.data?.planId);
  const durationKey = String(req.data?.durationKey || '');
  if (!Number.isInteger(planId) || planId <= 0) throw new HttpsError('invalid-argument', 'Choose a valid Arena Pass tier.');
  const planSnap = await db.doc(`arena_pass_plans/${planId}`).get();
  if (!planSnap.exists || planSnap.data()?.is_active !== true || planSnap.data()?.is_free_tier === true) {
    throw new HttpsError('failed-precondition', 'This Arena Pass tier is not available.');
  }
  const durationRows = await db.collection('arena_pass_plan_durations').where('plan_id', '==', planId).get();
  const duration = durationRows.docs.map(d => d.data()).find(d => d.duration_key === durationKey && d.is_active === true);
  if (!duration) throw new HttpsError('failed-precondition', 'This membership duration is not available.');
  const plan: any = planSnap.data();
  const months = Number(duration.duration_months);
  const price = round2(Number(duration.price));
  const monthlyCouponCount = Number(plan.monthly_coupon_count || 0);
  const monthlyCouponValue = Number(plan.monthly_coupon_value || 0);
  const couponCount = monthlyCouponCount * months;
  if (!Number.isInteger(months) || months < 1 || months > 24 || !Number.isFinite(price) || price <= 0
    || !Number.isInteger(monthlyCouponCount) || monthlyCouponCount < 0
    || !Number.isFinite(monthlyCouponValue) || monthlyCouponValue < 0 || couponCount > 100) {
    throw new HttpsError('failed-precondition', 'This Arena Pass plan has invalid pricing or reward settings. Contact the administrator.');
  }

  const eco = await getEconomy();
  const started = new Date();
  const end = addMonths(started, months);
  const subscriptionId = newId();
  const orderId = newId();
  const ledgerId = newId();
  const createdAt = now();
  const subscriptionRef = db.doc(`arena_pass_subscriptions/${subscriptionId}`);
  const wallet = walletRef(Number(player.id));
  const existingQuery = db.collection('arena_pass_subscriptions').where('player_id', '==', player.id);
  const referralId = player.referred_by_player_id == null ? null : Number(player.referred_by_player_id);
  const referralRewardRef = db.doc(`arena_pass_referral_rewards/${player.id}`);
  const referrer = referralId ? await db.doc(`player_profiles/${referralId}`).get() : null;
  const coupons = Array.from({ length: couponCount }, (_, index) => ({
    id: newId(),
    code: couponCode(`PASS-${String(plan.tier_key || 'MEMBER').toUpperCase()}`),
    value: round2(monthlyCouponValue),
    expires_at: addMonths(started, index + 1).toISOString(),
  }));
  const referralCoupons = referralId && referrer?.exists ? [
    { id: newId(), playerId: referralId, code: couponCode('REF'), value: round2(monthlyCouponValue) },
    { id: newId(), playerId: Number(player.id), code: couponCode('WELCOME'), value: round2(monthlyCouponValue) },
    { id: newId(), playerId: referralId, code: couponCode('REFBONUS'), value: round2(monthlyCouponValue) },
  ] : [];

  const outcome = await db.runTransaction(async tx => {
    const [walletSnap, subscriptionSnap, referralSnap] = await Promise.all([
      tx.get(wallet), tx.get(existingQuery), tx.get(referralRewardRef),
    ]);
    const buckets = readBuckets(walletSnap.data());
    const balance = round2(buckets.deposit + buckets.winnings + buckets.bonus);
    if (balance + 0.001 < price) return { success: false, wallet_balance_before: balance, plan_price: price };
    const bonusCap = round2(price * Math.max(0, Number(eco.bonus.max_bonus_percent_per_entry || 0)) / 100);
    const useBonus = Math.min(buckets.bonus, bonusCap, price);
    let remainder = round2(price - useBonus);
    const useDeposit = Math.min(buckets.deposit, remainder);
    remainder = round2(remainder - useDeposit);
    const useWinnings = Math.min(buckets.winnings, remainder);
    remainder = round2(remainder - useWinnings);
    if (remainder > 0.001) return { success: false, wallet_balance_before: balance, plan_price: price };

    const previous = subscriptionSnap.docs
      .map(d => d.data())
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
    const previousEnd = previous?.current_period_end ? new Date(previous.current_period_end) : null;
    const streak = previousEnd && !Number.isNaN(previousEnd.getTime()) && previousEnd.getTime() > started.getTime() - 5 * 86400000
      ? Number(previous.streak_months || 0) + months : months;
    const nextBuckets = {
      deposit: round2(buckets.deposit - useDeposit),
      winnings: round2(buckets.winnings - useWinnings),
      bonus: round2(buckets.bonus - useBonus),
    };
    tx.set(wallet, { ...nextBuckets, updated_at: createdAt }, { merge: true });
    tx.set(db.doc(`wallet_transactions/${ledgerId}`), {
      id: ledgerId, player_id: player.id, type: 'entry_fee', amount: price, status: 'approved',
      bucket: null, split: { bonus: useBonus, deposit: useDeposit, winnings: useWinnings },
      reference_note: `${plan.name || 'Arena Pass'} subscription (${durationKey})`,
      created_at: createdAt, updated_at: createdAt,
    });
    tx.set(subscriptionRef, {
      id: subscriptionId, player_id: player.id, plan_id: planId, status: 'active',
      started_at: started.toISOString(), current_period_end: end.toISOString(),
      cancel_at_period_end: false, streak_months: streak, duration_key: durationKey,
      duration_months: months, is_legacy: false, created_at: createdAt, updated_at: createdAt,
    });
    tx.set(db.doc(`arena_pass_payment_orders/${orderId}`), {
      id: orderId, player_id: player.id, plan_id: planId, subscription_id: subscriptionId,
      amount: price, status: 'paid', payment_method: 'wallet',
      reference_note: `${plan.name || 'Arena Pass'} subscription`,
      duration_key: durationKey, duration_months: months, created_at: createdAt,
    });
    coupons.forEach(coupon => tx.set(db.doc(`pass_coupons/${coupon.id}`), {
      id: coupon.id, player_id: player.id, subscription_id: subscriptionId, plan_id: planId,
      tier_key: plan.tier_key ?? null, code: coupon.code, value: coupon.value, status: 'available',
      issued_at: createdAt, expires_at: coupon.expires_at, used_at: null, used_tournament_id: null,
    }));
    if (!referralSnap.exists() && referralCoupons.length) {
      referralCoupons.forEach(coupon => tx.set(db.doc(`pass_coupons/${coupon.id}`), {
        id: coupon.id, player_id: coupon.playerId, subscription_id: coupon.playerId === Number(player.id) ? subscriptionId : null,
        plan_id: planId, tier_key: plan.tier_key ?? null, code: coupon.code, value: coupon.value,
        status: 'available', issued_at: createdAt,
        expires_at: new Date(started.getTime() + 60 * 86400000).toISOString(), used_at: null, used_tournament_id: null,
      }));
      tx.set(referralRewardRef, {
        id: player.id, referrer_player_id: referralId, referred_player_id: player.id,
        subscription_id: subscriptionId, created_at: createdAt,
        referral_coupon_ids: referralCoupons.map(c => c.id),
      });
    }
    return { success: true, subscription_id: subscriptionId, wallet_balance_before: balance, plan_price: price };
  });
  return outcome;
});

export const cancelArenaPassSubscription = onCall(async req => {
  const { email } = requireAuth(req);
  const player = await myPlayer(email);
  const subscriptionId = Number(req.data?.subscriptionId);
  if (!Number.isInteger(subscriptionId) || subscriptionId <= 0) throw new HttpsError('invalid-argument', 'Invalid membership.');
  const ref = db.doc(`arena_pass_subscriptions/${subscriptionId}`);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || Number(snap.data()?.player_id) !== Number(player.id) || snap.data()?.status !== 'active') {
      throw new HttpsError('not-found', 'Active membership not found.');
    }
    tx.update(ref, { cancel_at_period_end: true, updated_at: now() });
  });
  return { success: true };
});
