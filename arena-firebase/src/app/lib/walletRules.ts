// Centralized wallet/tournament money rules shared across player-facing pages
// and dialogs, so limits stay consistent in one place.

export const SUNDAY_SPECIAL_CASH_FEE = 1;

export const MIN_DEPOSIT = 51;
export const MAX_DEPOSIT = 200000;

// Minimum withdrawal amount; players can withdraw any amount above this
// (no "multiples of 5" restriction).
export const MIN_WITHDRAWAL = 50;

// Every withdrawal must always leave at least this much balance in the
// player's wallet.
export const MIN_WALLET_BALANCE_AFTER_WITHDRAWAL = 1;

// Deposits/withdrawals apply this platform fee internally...
export const PLATFORM_FEE_PERCENT = 0.52;
// ...but the fee shown to players in the UI is always displayed as 0.5%.
export const DISPLAY_FEE_PERCENT = 0.5;

export function calcPlatformFee(amount: number): number {
  return Math.round(amount * (PLATFORM_FEE_PERCENT / 100) * 100) / 100;
}

export function calcDisplayFee(amount: number): number {
  return Math.round(amount * (DISPLAY_FEE_PERCENT / 100) * 100) / 100;
}

export function calcNetAmount(amount: number): number {
  return Math.round((amount - calcPlatformFee(amount)) * 100) / 100;
}

// A withdrawal request stays in a cancellable Pending state for this long
// before it proceeds for payout; the player can cancel any time before then.
export const WITHDRAWAL_CANCEL_WINDOW_MINUTES = 150; // 2h 30m

// A wallet-to-wallet transfer stays in a cancellable Pending state for this
// long before it completes; the sender can cancel any time before then.
export const TRANSFER_CANCEL_WINDOW_MINUTES = 300; // 5h

// Transfers apply the same real platform fee as deposits, though the fee
// shown to players in the UI is always displayed as 0.5% (reuses
// calcPlatformFee/calcDisplayFee/PLATFORM_FEE_PERCENT/DISPLAY_FEE_PERCENT).
export const MIN_TRANSFER_AMOUNT = 10;

// Every transfer must always leave at least this much balance in the
// sender's wallet after the transferred amount and fee are deducted.
export const MIN_WALLET_BALANCE_AFTER_TRANSFER = 1;

// Deposit QR/payment session validity window shown as a countdown.
export const DEPOSIT_SESSION_MINUTES = 15;

// Daily withdrawal amount caps by membership tier (also mirrored on
// arena_pass_plans.daily_withdrawal_cap so admins can edit them).
export const DAILY_WITHDRAWAL_AMOUNT_CAP: Record<string, number> = {
  normal: 2000,
  pass: 2500,
  pro: 3000,
  elite: 5000,
};

// Daily withdrawal request-count caps by membership tier.
export const DAILY_WITHDRAWAL_REQUEST_CAP: Record<string, number> = {
  normal: 2,
  pass: 2,
  pro: 3,
  elite: 3,
};

// Sunday Special join caps by membership tier.
export const SUNDAY_SPECIAL_JOIN_CAP: Record<string, number> = {
  normal: 5,
  pass: 5,
  pro: 7,
  elite: 7,
};

// Quest coins expire this many days after being minted.
export const QUEST_COIN_EXPIRY_DAYS = 28;
