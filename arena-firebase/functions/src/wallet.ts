import { onCall, onRequest } from 'firebase-functions/v2/https';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  db, HttpsError, now, newId, stablePlayerId, round2, getEconomy, requireAuth, requireAdmin, requirePermission, myPlayer,
  walletRef, readBuckets, creditInTx, bumpInTx, notifyInTx, requireMoneyFeaturesEnabled,
} from './common';
import { createGatewayOrder } from './gateways';

// Admin records physical cash only after receiving it in person. The wallet
// bucket and transaction ledger are updated atomically; the receipt reference
// prevents the same cash collection from being credited twice.
export const recordCashDeposit = onCall(async req => {
  const { email } = await requirePermission(req, 'wallet_approvals');
  await requireMoneyFeaturesEnabled();
  const playerEmail = String(req.data?.playerEmail || '').trim().toLowerCase();
  const reference = String(req.data?.reference || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);
  const amount = round2(Number(req.data?.amount));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(playerEmail)) {
    throw new HttpsError('invalid-argument', 'Enter the player account email.');
  }
  if (reference.length < 4) throw new HttpsError('invalid-argument', 'Enter a cash receipt/reference number (at least 4 characters).');
  const eco = await getEconomy();
  if (!(amount >= eco.min_deposit && amount <= eco.max_deposit)) {
    throw new HttpsError('invalid-argument', `Cash deposit must be ₹${eco.min_deposit}–₹${eco.max_deposit}`);
  }
  const profileQuery = await db.collection('player_profiles').where('user_email', '==', playerEmail).limit(2).get();
  if (profileQuery.empty) throw new HttpsError('not-found', 'No Arena League player has that email address.');
  if (profileQuery.size > 1) throw new HttpsError('failed-precondition', 'More than one player profile matches this email. Contact support.');
  const player = profileQuery.docs[0].data() as any;
  const playerId = Number(player.id);
  if (!Number.isSafeInteger(playerId) || playerId <= 0) throw new HttpsError('failed-precondition', 'Player profile has an invalid wallet ID.');

  const clientRef = `cash_${reference}`;
  const id = newId();
  const fee = round2(amount * eco.deposit_fee_percent / 100);
  const net = round2(amount - fee);
  await db.runTransaction(async tx => {
    const duplicate = await tx.get(db.collection('wallet_transactions').where('client_ref', '==', clientRef).limit(1));
    if (!duplicate.empty) throw new HttpsError('already-exists', 'This cash receipt reference has already been credited.');
    const walletSnap = await tx.get(walletRef(playerId));
    if (!walletSnap.exists) throw new HttpsError('failed-precondition', 'Player wallet is not initialized.');
    const buckets = readBuckets(walletSnap.data());
    tx.set(walletRef(playerId), { deposit: round2(buckets.deposit + net), updated_at: now() }, { merge: true });
    tx.create(db.doc(`wallet_transactions/${id}`), {
      id, player_id: playerId, type: 'deposit', amount, net_amount: net, fee_amount: fee,
      status: 'approved', bucket: 'deposit', deposit_method: 'manual_cash',
      client_ref: clientRef, reference_note: `Cash received in person · Receipt ${reference}`,
      reviewed_by: email, created_at: now(), updated_at: now(),
    });
    notifyInTx(tx, playerId, 'Cash deposit credited', `₹${net.toFixed(2)} has been added to your Arena League wallet.`, 'success');
  });
  return { id, playerId, amount, netAmount: net };
});

// ---------------------------------------------------------------- profile
export const createProfile = onCall(async req => {
  // Profile bootstrap is the only callable that permits an unverified email. It creates
  // an empty wallet/profile so players can enter the app; all money actions still use
  // requireAuth(), which continues to enforce verified email.
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in required');
  const uid = req.auth.uid;
  const email = String(req.auth.token.email || '').trim().toLowerCase();
  if (!email) throw new HttpsError('failed-precondition', 'Sign in with an email address to create your player profile.');
  const emailVerified = req.auth.token.email_verified === true;
  const existing = await db.collection('player_profiles').where('user_email', '==', email).limit(1).get();
  if (!existing.empty) {
    const existingProfile = existing.docs[0];
    if (existingProfile.data().uid && existingProfile.data().uid !== uid) throw new HttpsError('permission-denied', 'This player profile belongs to another account.');
    if (!existingProfile.data().uid) {
      if (!emailVerified) throw new HttpsError('failed-precondition', 'Verify your email before linking an existing player profile.');
      await existingProfile.ref.update({ uid, updated_at: now() });
    }
    const existingId = Number(existingProfile.data().id);
    const existingWallet = walletRef(existingId);
    await db.runTransaction(async tx => {
      const snap = await tx.get(existingWallet);
      if (!snap.exists) tx.create(existingWallet, { deposit: 0, winnings: 0, bonus: 0, updated_at: now() });
    });
    return { id: existingProfile.data().id };
  }

  // Avoid an extra settings read during ordinary unverified account bootstrap.
  const eco = emailVerified ? await getEconomy() : null;
  const username = String(req.data?.username || email.split('@')[0]).trim().slice(0, 24);
  const refCode = req.data?.referredByCode ? String(req.data.referredByCode).trim().toUpperCase() : null;
  let referrer: any = null;
  // Referral/signup rewards are issued only after email verification to prevent
  // unverified throwaway accounts from farming wallet bonuses.
  if (refCode && emailVerified) {
    const match = await db.collection('player_profiles').where('referral_code', '==', refCode).limit(1).get();
    if (!match.empty && match.docs[0].data().user_email !== email) referrer = match.docs[0].data();
  }
  const id = stablePlayerId(uid);
  const profileRef = db.doc(`player_profiles/${id}`);
  const wallet = walletRef(id);
  const code = 'AP-' + id.toString(36).toUpperCase();
  const timestamp = now();

  await db.runTransaction(async tx => {
    const [profileSnap, referrerWalletSnap] = await Promise.all([
      tx.get(profileRef),
      referrer ? tx.get(walletRef(Number(referrer.id))) : Promise.resolve(null),
    ]);
    if (profileSnap.exists) {
      if (profileSnap.data()?.uid === uid) return;
      throw new HttpsError('already-exists', 'Player ID collision. Contact Arena League support.');
    }
    tx.create(profileRef, {
      id, uid, user_email: email, username, avatar_url: req.data?.avatarUrl || null, status: 'active',
      total_wins: 0, total_matches: 0, points: 0, referral_code: code,
      referred_by_player_id: referrer?.id ?? null, is_program_partner: false,
      created_at: timestamp, updated_at: timestamp,
    });
    let buckets = { deposit: 0, winnings: 0, bonus: 0 };
    const referralWelcome = emailVerified && referrer ? Number(eco?.referral.referred_signup_reward || 0) : 0;
    const totalWelcomeBonus = emailVerified ? round2(Number(eco?.bonus.signup_bonus || 0) + referralWelcome) : 0;
    if (totalWelcomeBonus > 0) {
      buckets = creditInTx(tx, {
        player_id: id, type: 'bonus', amount: totalWelcomeBonus, bucket: 'bonus',
        reference_note: referrer ? 'Welcome and referral bonus' : 'Welcome bonus',
      }, buckets);
      notifyInTx(tx, id, 'Welcome bonus', `₹${totalWelcomeBonus} bonus credited.`, 'success');
    } else {
      tx.create(wallet, { deposit: 0, winnings: 0, bonus: 0, updated_at: timestamp });
    }
    if (referrer) {
      tx.create(db.doc(`referrals/${id}`), {
        id, referrer_player_id: referrer.id, referred_player_id: id, status: 'joined',
        month: timestamp.slice(0, 7), created_at: timestamp, first_deposit_paid: false,
      });
      if (Number(eco?.referral.referrer_signup_reward || 0) > 0) {
        creditInTx(tx, {
          player_id: Number(referrer.id), type: 'bonus', amount: Number(eco?.referral.referrer_signup_reward || 0),
          bucket: 'bonus', reference_note: `Referral signup reward: ${username}`,
        }, readBuckets(referrerWalletSnap?.data()));
      }
    }
  });
  return { id };
});

// ---------------------------------------------------------------- deposits
// Two methods are kept: 'manual_upi' (player pays admin UPI, enters UTR, admin approves)
// and 'gateway' (any gateway the admin configured; credited only by verified webhook).
export const submitDeposit = onCall(async req => {
  const { email, uid } = requireAuth(req);
  await requireMoneyFeaturesEnabled();
  const eco = await getEconomy();
  const p = await myPlayer(email);
  if (p.uid && p.uid !== uid) throw new HttpsError('permission-denied', 'Player profile does not belong to this account.');
  const depositMode = (await db.doc('settings/deposit_mode').get()).data()?.deposit_mode ?? 'disabled';
  const method = String(req.data?.method || 'manual_upi');
  if (!['manual_upi', 'gateway'].includes(method) || (depositMode !== method && depositMode !== 'both')) {
    throw new HttpsError('failed-precondition', 'The selected deposit method is not enabled by the administrator.');
  }
  const amount = round2(+req.data?.amount);
  if (!(amount >= eco.min_deposit && amount <= eco.max_deposit)) throw new HttpsError('invalid-argument', `Deposit must be ₹${eco.min_deposit}–₹${eco.max_deposit}`);
  const clientRef = String(req.data?.clientRef || '');
  if (!clientRef) throw new HttpsError('invalid-argument', 'clientRef required');
  const dup = await db.collection('wallet_transactions').where('client_ref', '==', clientRef).limit(1).get();
  if (!dup.empty) return { id: dup.docs[0].data().id, duplicate: true };

  const fee = round2(amount * eco.deposit_fee_percent / 100);
  const base: any = {
    player_id: p.id, type: 'deposit', amount, bucket: 'deposit', client_ref: clientRef, fee_amount: fee,
    display_fee_amount: round2(amount * 0.5 / 100), net_amount: round2(amount - fee),
    session_expires_at: req.data?.sessionExpiresAt || null, created_at: now(), updated_at: now(),
  };
  const id = newId();
  if (method === 'manual_upi') {
    if (!req.data?.payerUpiId || !req.data?.utrNumber) throw new HttpsError('invalid-argument', 'UPI id and UTR required');
    const utr = String(req.data.utrNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const payerUpiId = String(req.data.payerUpiId || '').trim();
    if (utr.length < 4 || utr.length > 64 || !/^[\\w.\\-]{2,256}@[\\w]{2,64}$/.test(payerUpiId)) {
      throw new HttpsError('invalid-argument', 'Enter a valid UTR and payer UPI ID.');
    }
    await db.runTransaction(async tx => {
      const duplicateUtr = await tx.get(db.collection('wallet_transactions').where('utr_number', '==', utr).limit(1));
      if (!duplicateUtr.empty) throw new HttpsError('already-exists', 'This UTR/reference number has already been submitted.');
      tx.create(db.doc(`wallet_transactions/${id}`), { ...base, id, status: 'pending', deposit_method: 'manual_upi',
        upi_id: req.data.upiId || null, payer_upi_id: payerUpiId, utr_number: utr });
    });
    return { id, status: 'pending', method: 'manual_upi' };
  }
  // Gateway checkout is currently implemented only for ZapUPI. No wallet credit occurs
  // here; the ZapUPI webhook is double-checked against its Order Status API first.
  const gatewayId = String(req.data?.paymentGatewayId || '');
  if (!gatewayId) throw new HttpsError('invalid-argument', 'Select the active ZapUPI gateway.');
  const order = await createGatewayOrder(gatewayId, amount, String(id), email);
  await db.doc(`wallet_transactions/${id}`).set({ ...base, id, status: 'pending', deposit_method: 'gateway',
    payment_gateway_id: order.gatewayId, gateway_order_id: order.orderId, gateway_provider: 'zapupi' });
  return { id, status: 'pending', method: 'gateway', checkoutUrl: order.checkoutUrl, orderId: order.orderId };
});

/** Shared by manual approval and gateway webhook. Idempotent. Applies deposit bonus + referral reward. */
export async function settleDeposit(txId: number, reviewer: string, approve: boolean, gatewayRef?: string) {
  const eco = await getEconomy();
  const ref = db.doc(`wallet_transactions/${txId}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (!s.exists) throw new HttpsError('not-found', 'Deposit not found');
    const d: any = s.data();
    if (d.type !== 'deposit' || d.status !== 'pending') return; // idempotent
    if (!approve) {
      tx.update(ref, { status: 'rejected', reviewed_by: reviewer, updated_at: now() });
      notifyInTx(tx, d.player_id, 'Deposit rejected', `Your deposit of ₹${d.amount} was rejected.`, 'warning');
      return;
    }
    const ps = await tx.get(db.doc(`player_profiles/${d.player_id}`));
    const firstDepositQ = await tx.get(db.collection('wallet_transactions').where('player_id', '==', d.player_id).where('type', '==', 'deposit').where('status', '==', 'approved').limit(1));
    const refDoc = await tx.get(db.doc(`referrals/${d.player_id}`));
    const w = await tx.get(walletRef(d.player_id));
    let b = readBuckets(w.data());
    // The platform fee is a real charge; players receive the net amount into the deposit bucket.
    tx.update(ref, { status: 'approved', reviewed_by: reviewer, gateway_ref: gatewayRef || null, updated_at: now() });
    b = bumpInTx(tx, d.player_id, 'deposit', d.net_amount ?? d.amount, b);
    notifyInTx(tx, d.player_id, 'Deposit successful', `₹${d.net_amount ?? d.amount} added to your wallet.`, 'success');
    const bn = eco.bonus;
    if (bn.deposit_bonus_percent > 0 && d.amount >= bn.deposit_bonus_min_deposit) {
      const bonus = Math.min(round2(d.amount * bn.deposit_bonus_percent / 100), bn.deposit_bonus_max);
      if (bonus > 0) { b = creditInTx(tx, { player_id: d.player_id, type: 'bonus', amount: bonus, bucket: 'bonus', reference_note: 'Deposit bonus' }, b); }
    }
    const r: any = refDoc.exists ? refDoc.data() : null;
    if (r && !r.first_deposit_paid && firstDepositQ.empty && d.amount >= eco.referral.first_deposit_min && eco.referral.first_deposit_reward > 0) {
      const rw = await tx.get(walletRef(r.referrer_player_id));
      creditInTx(tx, { player_id: r.referrer_player_id, type: 'bonus', amount: eco.referral.first_deposit_reward, bucket: 'bonus', reference_note: `Referral: ${ps.data()?.username} first deposit` }, readBuckets(rw.data()));
      tx.update(refDoc.ref, { first_deposit_paid: true, status: 'qualified', qualified_month: now().slice(0, 7) });
    } else if (r && !r.qualified_month && d.amount >= eco.referral.first_deposit_min) {
      tx.update(refDoc.ref, { status: 'qualified', qualified_month: now().slice(0, 7) });
    }
  });
}

export const reviewDeposit = onCall(async req => {
  const { email } = await requirePermission(req, 'wallet_approvals');
  const id = Number(req.data?.id);
  const snap = await db.doc(`wallet_transactions/${id}`).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Deposit not found');
  if (snap.data()?.deposit_method === 'gateway' && req.data?.status === 'approved') {
    throw new HttpsError('failed-precondition', 'Gateway deposits can only be credited after ZapUPI Order Status is verified by the webhook.');
  }
  await settleDeposit(id, email, req.data?.status === 'approved');
  return { ok: true };
});

// Generic webhook: each gateway row stores how to verify/parse its callback (see gateways.ts).
export const gatewayWebhook = onRequest(async (req, res) => {
  const respond = () => res.status(200).json({ status: 'ok' });
  try {
    const gid = String(req.query.gateway || '');
    const gr = (await db.doc(`payment_gateway_settings/${gid}`).get()).data() as any;
    if (!gr) { respond(); return; }
    const raw: Buffer = (req as any).rawBody;
    const body: any = req.body || {};
    const orderId = String(body.order_id || '');
    const incomingStatus = String(body.status || '').toLowerCase();
    if (!orderId || !['success', 'failed'].includes(incomingStatus)) { respond(); return; }

    if (String(gr.provider || '').toLowerCase() === 'zapupi') {
      // ZapUPI webhooks are not signed in the published API contract. Never trust the
      // callback alone: fetch the authoritative server-side order status before crediting.
      if (!gr.api_key || gr.mode !== 'live' || String(body.environment || '').toLowerCase() === 'test') { respond(); return; }
      const response = await fetch('https://pay.zapupi.com/api/order-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zap_key: gr.api_key, order_id: orderId }),
        signal: AbortSignal.timeout(15000),
      });
      const confirmation: any = await response.json().catch(() => ({}));
      const data = confirmation?.data || {};
      if (!response.ok || confirmation.status !== 'success' || String(data.order_id) !== orderId) { respond(); return; }
      const q = await db.collection('wallet_transactions').where('gateway_order_id', '==', orderId).limit(1).get();
      if (q.empty) { respond(); return; }
      const deposit: any = q.docs[0].data();
      if (deposit.status !== 'pending' || deposit.payment_gateway_id !== gid || deposit.type !== 'deposit') { respond(); return; }
      if (Math.abs(Number(data.amount) - Number(deposit.amount)) > 0.009 || Math.abs(Number(data.pay_amount ?? data.amount) - Number(deposit.amount)) > 0.009) { respond(); return; }
      if (String(data.environment || body.environment || '').toLowerCase() === 'test') { respond(); return; }
      const confirmedStatus = String(data.status || '').toLowerCase();
      if (confirmedStatus === 'success' && incomingStatus === 'success') {
        await settleDeposit(deposit.id, 'gateway:zapupi', true, String(data.txn_id || body.txn_id || orderId));
        await q.docs[0].ref.update({
          gateway_txn_id: String(data.txn_id || body.txn_id || ''),
          utr_number: String(data.utr || body.utr || ''),
          gateway_environment: String(data.environment || body.environment || ''),
        });
      } else if (confirmedStatus === 'failed' && incomingStatus === 'failed') {
        await settleDeposit(deposit.id, 'gateway:zapupi', false, String(data.txn_id || body.txn_id || orderId));
      }
      respond();
      return;
    }

    // Other providers retain the generic HMAC-SHA256 callback adapter.
    const g = { ...gr, ...(gr.extra_config || {}) };
    if (!g.webhook_secret) { res.status(401).send('webhook secret not configured'); return; }
    const header = String(req.header(g.signature_header || 'x-signature') || '');
    const calc = createHmac('sha256', g.webhook_secret).update(raw).digest('hex');
    const a = Buffer.from(header), b = Buffer.from(calc);
    if (a.length !== b.length || !timingSafeEqual(a, b)) { res.status(401).send('bad signature'); return; }
    const get = (path: string) => String(path || '').split('.').reduce((o: any, k) => o?.[k], body);
    const callbackOrderId = get(g.order_id_path || 'payload.payment.entity.order_id');
    const status = get(g.status_path || 'event');
    const ok = status === (g.success_value || 'payment.captured');
    const q = await db.collection('wallet_transactions').where('gateway_order_id', '==', callbackOrderId).limit(1).get();
    if (!q.empty) await settleDeposit(q.docs[0].data().id, `gateway:${g.gateway_name}`, ok, String(callbackOrderId));
    res.status(200).send('ok');
  } catch (e: any) {
    console.error('Payment webhook processing failed:', e?.message || e);
    // Return 200 so the provider does not endlessly retry malformed/irrelevant events.
    respond();
  }
});

// ---------------------------------------------------------------- withdrawals (WINNINGS ONLY)
export const requestWithdrawal = onCall(async req => {
  requireAuth(req);
  throw new HttpsError('failed-precondition',
    'Cash withdrawals are not available. Winners must use the Arena League prize-claim process.');
  const { email, uid } = requireAuth(req);
  const eco = await getEconomy();
  const p = await myPlayer(email);
  if (p.uid && p.uid !== uid) throw new HttpsError('permission-denied', 'Player profile does not belong to this account.');
  const payoutMethod = String(req.data?.payoutMethod || 'upi');
  if (!['upi', 'redeem_code'].includes(payoutMethod)) {
    throw new HttpsError('failed-precondition', 'Automatic gateway payouts are not connected. Choose a manual payout method.');
  }
  const amount = round2(+req.data?.amount);
  if (!(amount >= eco.min_withdrawal)) throw new HttpsError('invalid-argument', `Minimum withdrawal is ₹${eco.min_withdrawal}`);
  if (payoutMethod === 'upi') {
    const upiId = String(req.data?.upiId || '').trim();
    if (!/^[\\w.\\-]{2,256}@[\\w]{2,64}$/.test(upiId)) throw new HttpsError('invalid-argument', 'Enter a valid UPI ID.');
  } else {
    const gmail = String(req.data?.gmail || '').trim();
    if (gmail.length < 5 || gmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmail)) {
      throw new HttpsError('invalid-argument', 'Enter a valid email address for your redeem code.');
    }
  }
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const id = newId();
  await db.runTransaction(async tx => {
    const used = await tx.get(db.collection('wallet_transactions').where('player_id', '==', p.id)
      .where('type', '==', 'withdrawal').where('created_at', '>=', dayStart.toISOString()));
    const live = used.docs.map(d => d.data()).filter((d: any) => ['pending', 'approved'].includes(d.status));
    if (live.length >= eco.daily_withdrawal_request_cap) throw new HttpsError('resource-exhausted', 'Daily withdrawal request limit reached');
    if (live.reduce((s, d: any) => s + Number(d.amount || 0), 0) + amount > eco.daily_withdrawal_amount_cap) {
      throw new HttpsError('resource-exhausted', 'Daily withdrawal amount limit reached');
    }
    const w = await tx.get(walletRef(p.id));
    const b = readBuckets(w.data());
    // Only winnings can leave the platform. Deposits and bonus are never withdrawable.
    if (amount > round2(b.winnings - eco.min_balance_after_withdrawal)) throw new HttpsError('failed-precondition', 'You can only withdraw from your winnings balance');
    const fee = round2(amount * eco.withdrawal_fee_percent / 100);
    tx.set(walletRef(p.id), { winnings: round2(b.winnings - amount), updated_at: now() }, { merge: true }); // held while pending
    tx.set(db.doc(`wallet_transactions/${id}`), {
      id, player_id: p.id, type: 'withdrawal', amount, status: 'pending', bucket: 'winnings', fee_amount: fee, net_amount: round2(amount - fee),
      reference_note: req.data?.referenceNote || null, upi_id: req.data?.upiId || null, payout_method: payoutMethod,
      payout_execution: 'manual', // Approval records a manually completed transfer; it never sends funds.
      gmail: req.data?.gmail || null, name: String(req.data?.name || p.username || '').trim().slice(0, 100), email, cancellable_until: new Date(Date.now() + eco.withdrawal_cancel_minutes * 60000).toISOString(),
      created_at: now(), updated_at: now(),
    });
  });
  return { id };
});

export const cancelWithdrawal = onCall(async req => {
  const { email, uid } = requireAuth(req);
  const p = await myPlayer(email);
  if (p.uid && p.uid !== uid) throw new HttpsError('permission-denied', 'Player profile does not belong to this account.');
  const ref = db.doc(`wallet_transactions/${Number(req.data?.id)}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref); const d: any = s.data();
    if (!d || d.player_id !== p.id || d.type !== 'withdrawal' || d.status !== 'pending') throw new HttpsError('failed-precondition', 'Cannot cancel');
    if (d.cancellable_until && d.cancellable_until < now()) throw new HttpsError('failed-precondition', 'Cancel window has passed');
    const w = await tx.get(walletRef(p.id));
    tx.set(walletRef(p.id), { winnings: round2(readBuckets(w.data()).winnings + d.amount), updated_at: now() }, { merge: true });
    tx.update(ref, { status: 'cancelled', updated_at: now() });
  });
  return { ok: true };
});

export const reviewWithdrawal = onCall(async req => {
  const { email } = await requirePermission(req, 'wallet_approvals');
  const approve = req.data?.status === 'approved';
  if (approve) {
    throw new HttpsError('failed-precondition',
      'Cash withdrawals are disabled. Fulfil physical and in-game rewards through prize claims.');
  }
  const ref = db.doc(`wallet_transactions/${Number(req.data?.id)}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref); const d: any = s.data();
    if (!d || d.type !== 'withdrawal' || d.status !== 'pending') throw new HttpsError('failed-precondition', 'Not pending');
    if (!approve) {
      const w = await tx.get(walletRef(d.player_id));
      tx.set(walletRef(d.player_id), { winnings: round2(readBuckets(w.data()).winnings + d.amount), updated_at: now() }, { merge: true });
    }
    tx.update(ref, { status: approve ? 'approved' : 'rejected', reviewed_by: email, redeem_code: req.data?.redeemCode || d.redeem_code || null, updated_at: now() });
    notifyInTx(tx, d.player_id, approve ? 'Withdrawal approved' : 'Withdrawal rejected', `Your withdrawal of ₹${d.amount} was ${approve ? 'approved' : 'rejected and returned to winnings'}.`, approve ? 'success' : 'warning');
  });
  return { ok: true };
});

// ---------------------------------------------------------------- admin bonus
export const grantBonus = onCall(async req => {
  const { email } = requireAdmin(req);
  const playerId = Number(req.data?.playerId); const amount = round2(+req.data?.amount);
  if (!playerId || !amount) throw new HttpsError('invalid-argument', 'playerId and amount required');
  await db.runTransaction(async tx => {
    const w = await tx.get(walletRef(playerId));
    const b = readBuckets(w.data());
    if (amount < 0 && b.bonus + amount < 0) throw new HttpsError('failed-precondition', 'Bonus balance would go negative');
    creditInTx(tx, { player_id: playerId, type: amount > 0 ? 'bonus' : 'bonus_revoked', amount, bucket: 'bonus', reference_note: req.data?.note || `Admin ${email}` }, b);
    if (amount > 0) notifyInTx(tx, playerId, 'Bonus received', `₹${amount} bonus credited${req.data?.note ? ': ' + req.data.note : ''}.`, 'success');
  });
  return { ok: true };
});

/** Used by tournament flows: prizes always land in the withdrawable winnings bucket. */
export async function creditPrize(playerId: number, amount: number, note: string, tournamentId: number | null) {
  await db.runTransaction(async tx => {
    const w = await tx.get(walletRef(playerId));
    creditInTx(tx, { player_id: playerId, type: 'prize', amount, bucket: 'winnings', reference_note: note, tournament_id: tournamentId }, readBuckets(w.data()));
    notifyInTx(tx, playerId, 'Prize credited', `₹${amount} added to your winnings.`, 'success');
  });
}

// ---------------------------------------------------------------- pick a manual UPI / gateway (rotation-aware)
async function pick(col: string, rotationDoc: string, defaultRotate: boolean, extraFilter: (d: any) => boolean = () => true) {
  const rot = (await db.doc(rotationDoc).get()).data() as any;
  const rotate = rot?.rotate_usage ?? defaultRotate;
  const snap = await db.collection(col).where('is_active', '==', true).get();
  const rows = snap.docs.filter(d => extraFilter(d.data()) && (rotate || d.data().is_primary)).sort((a, b) => {
    const x: any = a.data(), y: any = b.data();
    return (x.usage_count || 0) - (y.usage_count || 0) || String(x.last_used_at || '').localeCompare(String(y.last_used_at || ''));
  });
  if (!rows.length) throw new HttpsError('failed-precondition', 'No payment method is available right now');
  await rows[0].ref.update({ usage_count: ((rows[0].data() as any).usage_count || 0) + 1, last_used_at: now() });
  return rows[0].data() as any;
}
export const pickUpi = onCall(async req => { requireAuth(req); const u = await pick('upi_payment_settings', 'settings/upi_rotation', true); return { id: u.id, upi_id: u.upi_id, qr_image_url: u.qr_image_url || null, label: u.label || null }; });
export const pickGateway = onCall(async req => {
  requireAuth(req);
  const g = await pick('payment_gateway_settings', 'settings/gateway_rotation', false, d =>
    String(d.provider || '').toLowerCase() === 'zapupi'
    && d.supports_deposits === true
    && String(d.mode || '').toLowerCase() === 'live'
    && typeof d.api_key === 'string'
    && d.api_key.trim().length > 0);
  return { id: g.id, gateway_name: g.gateway_name, mode: g.mode, provider: g.provider };
});
