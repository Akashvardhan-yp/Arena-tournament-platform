import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, CallableRequest } from 'firebase-functions/v2/https';

initializeApp();
export const db = getFirestore();
export { FieldValue, HttpsError };

export const now = () => new Date().toISOString();
export const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export const stablePlayerId = (uid: string) => {
  let hash = 14695981039346656037n;
  for (let i = 0; i < uid.length; i++) {
    hash ^= BigInt(uid.charCodeAt(i));
    hash = (hash * 1099511628211n) & 0x1fffffffffffffn;
  }
  return Number(hash || 1n);
};
export const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Server-side kill switch for all new real-money operations.
 * Missing configuration is treated as disabled (fail closed).
 */
export async function requireMoneyFeaturesEnabled() {
  const gate = await db.doc('settings/money_feature_gate').get();
  if (gate.data()?.enabled !== true) {
    throw new HttpsError(
      'failed-precondition',
      'Real-money features are currently disabled. Complete the required compliance review before activation.',
    );
  }
}

// ---------- Admin-managed economy (every charge / reward lives here) ----------
export type Economy = {
  deposit_fee_percent: number; withdrawal_fee_percent: number; transfer_fee_percent: number;
  min_deposit: number; max_deposit: number; min_withdrawal: number;
  withdrawal_cancel_minutes: number; min_balance_after_withdrawal: number;
  daily_withdrawal_amount_cap: number; daily_withdrawal_request_cap: number;
  bonus: {
    signup_bonus: number; deposit_bonus_percent: number; deposit_bonus_min_deposit: number;
    deposit_bonus_max: number; max_bonus_percent_per_entry: number; expiry_days: number;
  };
  referral: {
    referrer_signup_reward: number; referred_signup_reward: number;
    first_deposit_reward: number; first_deposit_min: number;
    leaderboard_enabled: boolean; leaderboard_rewards: { rank: number; reward: number }[];
  };
  affiliate: {
    enabled: boolean; rate_per_1000_views: number; min_views: number; max_payout_per_video: number;
    window_days: number; max_videos_per_user: number; payout_bucket: 'winnings' | 'bonus'; require_approval: boolean;
  };
};

export const DEFAULT_ECONOMY: Economy = {
  deposit_fee_percent: 0.52, withdrawal_fee_percent: 0.52, transfer_fee_percent: 0.52,
  min_deposit: 51, max_deposit: 200000, min_withdrawal: 50,
  withdrawal_cancel_minutes: 150, min_balance_after_withdrawal: 0,
  daily_withdrawal_amount_cap: 2000, daily_withdrawal_request_cap: 2,
  bonus: { signup_bonus: 0, deposit_bonus_percent: 0, deposit_bonus_min_deposit: 100, deposit_bonus_max: 100, max_bonus_percent_per_entry: 50, expiry_days: 30 },
  referral: { referrer_signup_reward: 10, referred_signup_reward: 10, first_deposit_reward: 0, first_deposit_min: 100, leaderboard_enabled: true, leaderboard_rewards: [{ rank: 1, reward: 1000 }, { rank: 2, reward: 500 }, { rank: 3, reward: 250 }] },
  affiliate: { enabled: true, rate_per_1000_views: 50, min_views: 500, max_payout_per_video: 2000, window_days: 30, max_videos_per_user: 5, payout_bucket: 'winnings', require_approval: true },
};

export async function getEconomy(): Promise<Economy> {
  const snap = await db.doc('settings/economy').get();
  const s: any = snap.exists ? snap.data() : {};
  return {
    ...DEFAULT_ECONOMY, ...s,
    bonus: { ...DEFAULT_ECONOMY.bonus, ...(s.bonus || {}) },
    referral: { ...DEFAULT_ECONOMY.referral, ...(s.referral || {}) },
    affiliate: { ...DEFAULT_ECONOMY.affiliate, ...(s.affiliate || {}) },
  };
}

// ---------- auth helpers ----------
export function requireAuth(req: CallableRequest) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in required');
  if (req.auth.token.email_verified !== true) throw new HttpsError('failed-precondition', 'Verify your email before using Arena League.');
  return { uid: req.auth.uid, email: String(req.auth.token.email || '').toLowerCase() };
}
export function requireAdmin(req: CallableRequest) {
  const a = requireAuth(req);
  const roles: string[] = ((req.auth!.token as any).roles || []).map((r: string) => r.toLowerCase());
  const verifiedOwner = a.email === 'akashvardhan2006@gmail.com' && req.auth!.token.email_verified === true;
  if (!verifiedOwner && !roles.some(r => r === 'admin' || r === 'moderator')) {
    throw new HttpsError('permission-denied', 'Admins only');
  }
  return a;
}

export async function requireAnyPermission(req: CallableRequest, permissions: string[]) {
  const a = requireAuth(req);
  const roles: string[] = ((req.auth!.token as any).roles || []).map((r: string) => r.toLowerCase());
  const verifiedOwner = a.email === 'akashvardhan2006@gmail.com';
  if (verifiedOwner || roles.some(r => r === 'admin' || r === 'moderator')) return a;
  const staff = await db.doc(`staff_members/${a.uid}`).get();
  const data: any = staff.exists ? staff.data() : null;
  if (data?.active !== true || !Array.isArray(data.permissions)
    || !permissions.some(permission => data.permissions.includes(permission))) {
    throw new HttpsError('permission-denied', `Missing staff permission: ${permissions.join(' or ')}`);
  }
  return a;
}
export const requirePermission = (req: CallableRequest, permission: string) =>
  requireAnyPermission(req, [permission]);
export async function myPlayer(email: string) {
  const q = await db.collection('player_profiles').where('user_email', '==', email).limit(1).get();
  if (q.empty) throw new HttpsError('failed-precondition', 'Profile not created yet');
  return q.docs[0].data() as any;
}

// ---------- wallet buckets ----------
// deposit  : money the player paid in. Spendable on entries, NEVER withdrawable.
// winnings : prizes + affiliate/leaderboard payouts. Spendable AND withdrawable.
// bonus    : admin-managed promo credit. Spendable (capped per entry), never withdrawable.
export type Buckets = { deposit: number; winnings: number; bonus: number };
export const walletRef = (playerId: number) => db.doc(`wallets/${playerId}`);
export const readBuckets = (d: any): Buckets => ({ deposit: +d?.deposit || 0, winnings: +d?.winnings || 0, bonus: +d?.bonus || 0 });

export type LedgerEntry = {
  player_id: number; type: string; amount: number; status?: string; bucket?: keyof Buckets;
  reference_note?: string; tournament_id?: number | null; extra?: Record<string, any>;
};

// Adds a ledger row inside a Firestore transaction and (when approved) moves the bucket.
export function creditInTx(tx: FirebaseFirestore.Transaction, e: LedgerEntry, current: Buckets) {
  const amount = round2(e.amount);
  const next = { ...current };
  if (e.bucket) next[e.bucket] = round2(next[e.bucket] + amount);
  const id = newId();
  tx.set(db.doc(`wallet_transactions/${id}`), {
    id, player_id: e.player_id, type: e.type, amount, status: e.status || 'approved', bucket: e.bucket || null,
    reference_note: e.reference_note || null, tournament_id: e.tournament_id ?? null,
    created_at: now(), updated_at: now(), ...(e.extra || {}),
  });
  tx.set(walletRef(e.player_id), { ...next, updated_at: now() }, { merge: true });
  return next;
}

export function notifyInTx(tx: FirebaseFirestore.Transaction, playerId: number, title: string, message: string, type = 'info') {
  const id = newId();
  tx.set(db.doc(`notifications/${id}`), { id, player_id: playerId, title, message, type, is_read: false, created_at: now() });
}

/** Spend for a tournament entry. Order: bonus (capped %) -> deposit -> winnings. Throws when short. */
export function debitForEntryInTx(
  tx: FirebaseFirestore.Transaction, playerId: number, fee: number, b: Buckets,
  eco: Economy, tournamentId: number | null, registrationId?: string,
) {
  fee = round2(fee);
  const bonusCap = round2(fee * (eco.bonus.max_bonus_percent_per_entry / 100));
  const useBonus = Math.min(b.bonus, bonusCap, fee);
  let rest = round2(fee - useBonus);
  const useDeposit = Math.min(b.deposit, rest); rest = round2(rest - useDeposit);
  const useWin = Math.min(b.winnings, rest); rest = round2(rest - useWin);
  if (rest > 0.001) throw new HttpsError('failed-precondition', 'Insufficient wallet balance');
  const next = { bonus: round2(b.bonus - useBonus), deposit: round2(b.deposit - useDeposit), winnings: round2(b.winnings - useWin) };
  const id = newId();
  tx.set(db.doc(`wallet_transactions/${id}`), {
    id, player_id: playerId, type: 'entry_fee', amount: fee, status: 'approved', bucket: null,
    split: { bonus: useBonus, deposit: useDeposit, winnings: useWin }, tournament_id: tournamentId,
    registration_id: registrationId ?? null, created_at: now(), updated_at: now(),
  });
  tx.set(walletRef(playerId), { ...next, updated_at: now() }, { merge: true });
  return next;
}

/** Moves a bucket without writing a new ledger row (the request row itself is the ledger entry). */
export function bumpInTx(tx: FirebaseFirestore.Transaction, playerId: number, bucket: keyof Buckets, amount: number, current: Buckets) {
  const next = { ...current, [bucket]: round2(current[bucket] + amount) };
  tx.set(walletRef(playerId), { ...next, updated_at: now() }, { merge: true });
  return next;
}
