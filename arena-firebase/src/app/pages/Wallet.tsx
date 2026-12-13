import { useEffect, useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadWalletByPlayer from '@/actions/loadWalletByPlayer';
import loadWalletBalance from '@/actions/loadWalletBalance';
import loadWalletDailyActivity from '@/actions/loadWalletDailyActivity';
import loadWithdrawalEligibility from '@/actions/loadWithdrawalEligibility';
import createWalletRequest from '@/actions/createWalletRequest';
import cancelWithdrawalRequest from '@/actions/cancelWithdrawalRequest';
import cancelTransferRequest from '@/actions/cancelTransferRequest';
import completeDueTransfers from '@/actions/completeDueTransfers';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import PlatformTermsDialog from '@/app/components/PlatformTermsDialog';
import StatusBadge from '@/app/components/StatusBadge';
import WalletActivityChart from '@/app/components/WalletActivityChart';
import DepositDialog from '@/app/components/DepositDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { MIN_WITHDRAWAL, MIN_WALLET_BALANCE_AFTER_WITHDRAWAL } from '@/app/lib/walletRules';
import { ArrowDownCircle, ArrowUpCircle, Lock, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { WalletTransaction, WalletPayoutMethod } from '@/app/lib/types';

const isWithinCancelWindow = (value: unknown) => {
  const date = value && typeof value === 'object' && 'toDate' in value
    && typeof (value as { toDate?: unknown }).toDate === 'function'
    ? (value as { toDate: () => Date }).toDate()
    : new Date(String(value ?? ''));
  return Number.isFinite(date.getTime()) && date.getTime() > Date.now();
};

type WithdrawalEligibility = {
  tier_key: string;
  tier_name: string;
  daily_amount_cap: number;
  daily_request_cap: number;
  daily_used: number;
  daily_amount_used: number;
  daily_remaining_requests: number;
  daily_remaining_amount: number;
  can_withdraw: boolean;
};

export default function WalletPage() {
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [upiId, setUpiId] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<WalletPayoutMethod>('upi');
  const [gmail, setGmail] = useState('');
  const [recipientName, setRecipientName] = useState('');

  const [transactions, loading, , refresh]: [WalletTransaction[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadWalletByPlayer, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [balanceRows, , , refreshBalance] = useLoadAction(
    loadWalletBalance,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [dailyActivity, dailyActivityLoading] = useLoadAction(
    loadWalletDailyActivity,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [eligibilityRows, , , refreshEligibility]: [
    WithdrawalEligibility[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadWithdrawalEligibility, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  useEffect(() => {
    if (profile?.username && !recipientName) setRecipientName(profile.username);
  }, [profile?.username, recipientName]);

  const [createRequest, submitting] = useMutateAction(createWalletRequest);
  const [cancelRequest, cancelling] = useMutateAction(cancelWithdrawalRequest);
  const [cancelTransfer, cancellingTransfer] = useMutateAction(cancelTransferRequest);
  const [sweepDueTransfers] = useMutateAction(completeDueTransfers);

  useEffect(() => {
    sweepDueTransfers({}).then(() => {
      refresh();
      refreshBalance();
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const balance = balanceRows?.[0]?.balance ?? 0;
  const eligibility = eligibilityRows?.[0];
  const dailyAmountCap = eligibility?.daily_amount_cap ?? 2000;
  const dailyRequestCap = eligibility?.daily_request_cap ?? 2;
  const dailyUsed = eligibility?.daily_used ?? 0;
  const dailyAmountUsed = eligibility?.daily_amount_used ?? 0;
  const dailyRemainingRequests = eligibility?.daily_remaining_requests ?? dailyRequestCap;
  const dailyRemainingAmount = eligibility?.daily_remaining_amount ?? dailyAmountCap;
  const tierName = eligibility?.tier_name ?? 'Normal';
  const dailyLimitReached = dailyRemainingRequests <= 0;
  // New rule: only WINNINGS can be withdrawn (deposits and bonus stay in the wallet for entries).
  const winningsBalance = balanceRows?.[0]?.withdrawable ?? 0;
  const maxWithdrawableNow = Math.max(0, winningsBalance - MIN_WALLET_BALANCE_AFTER_WITHDRAWAL);

  const isRedeemCode = payoutMethod === 'redeem_code';
  const amountValue = Number(amount) || 0;
  const exceedsBalance = amountValue > maxWithdrawableNow;
  const belowMinimum = amountValue > 0 && amountValue < MIN_WITHDRAWAL;
  const exceedsDailyAmountCap = amountValue > 0 && amountValue > dailyRemainingAmount;
  const requiresUpi = payoutMethod === 'upi';
  const missingUpi = requiresUpi && !upiId.trim();
  const missingGmail = isRedeemCode && !gmail.trim();
  const missingRecipientName = recipientName.trim().length < 2;
  const canSubmit =
    !!amount &&
    amountValue > 0 &&
    !exceedsBalance &&
    !belowMinimum &&
    !exceedsDailyAmountCap &&
    !missingUpi &&
    !missingGmail &&
    !missingRecipientName &&
    !dailyLimitReached;

  const resetForm = () => {
    setAmount('');
    setNote('');
    setUpiId('');
    setGmail('');
    setRecipientName(profile?.username ?? user?.name ?? '');
    setPayoutMethod('upi');
  };

  const handleSubmit = async () => {
    if (!profile || !amount) return;
    if (dailyLimitReached) {
      toast.error(`You've reached your daily withdrawal limit of ${dailyRequestCap} request${dailyRequestCap === 1 ? '' : 's'}. Try again tomorrow.`);
      return;
    }
    if (belowMinimum) {
      toast.error(`Minimum withdrawal amount is ${formatCurrency(MIN_WITHDRAWAL)}.`);
      return;
    }
    if (amountValue > maxWithdrawableNow) {
      toast.error(`You must keep at least ${formatCurrency(MIN_WALLET_BALANCE_AFTER_WITHDRAWAL)} in your wallet.`);
      return;
    }
    if (exceedsDailyAmountCap) {
      toast.error(`You can withdraw up to ${formatCurrency(dailyRemainingAmount)} more today (${tierName} daily cap: ${formatCurrency(dailyAmountCap)}).`);
      return;
    }
    if (missingUpi) {
      toast.error('UPI ID is required.');
      return;
    }
    if (missingGmail) {
      toast.error('Gmail address is required to receive the redeem code.');
      return;
    }
    try {
      await createRequest({
        playerId: profile.id,
        type: 'withdrawal',
        amount,
        referenceNote: note || null,
        upiId: requiresUpi ? upiId.trim() : null,
        payoutMethod,
        gmail: isRedeemCode ? gmail.trim() : null,
        name: recipientName.trim(),
        email: user?.email ?? '',
      });
      toast.success('Withdrawal request submitted for admin approval.');
      setOpen(false);
      resetForm();
      refresh();
      refreshBalance();
      refreshEligibility();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit request.');
    }
  };

  const handleCancel = async (transactionId: number) => {
    try {
      await cancelRequest({ transactionId, playerId: profile?.id });
      toast.success('Withdrawal request cancelled.');
      refresh();
      refreshBalance();
      refreshEligibility();
    } catch {
      toast.error('Failed to cancel request.');
    }
  };

  const handleCancelTransfer = async (transactionId: number) => {
    try {
      await cancelTransfer({ transactionId, playerId: profile?.id });
      toast.success('Transfer cancelled.');
      refresh();
      refreshBalance();
    } catch {
      toast.error('Failed to cancel transfer.');
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl overflow-x-hidden p-3 sm:p-4 md:p-8">
      <PageHeader
        title="Wallet"
        description="Track your balance, add money instantly, or request a withdrawal."
        action={
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            {profile && <DepositDialog playerId={profile.id} onSuccess={() => { refresh(); refreshBalance(); }} />}
            <span className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
              Player transfers are paused on Firebase Spark to protect wallet balances.
            </span>
            <Dialog
              open={open}
              onOpenChange={o => {
                setOpen(o);
                if (!o) resetForm();
              }}
            >
              <DialogTrigger asChild>
                <Button variant="outline" className="min-w-0 flex-1 sm:flex-none">Withdraw</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>New Withdrawal Request</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div
                    className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                      dailyLimitReached
                        ? 'border-red-500/30 bg-red-500/10 text-red-600'
                        : 'border-border bg-muted/40 text-muted-foreground'
                    }`}
                  >
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {dailyUsed} of {dailyRequestCap} withdrawal request{dailyRequestCap === 1 ? '' : 's'} used today ·
                      {' '}
                      {formatCurrency(dailyAmountUsed)} of {formatCurrency(dailyAmountCap)} used today ({tierName} tier).
                      {dailyLimitReached && ' Limit reached, try again tomorrow.'}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Pending requests reserve your winnings and can be cancelled within 2h30m. Only your winnings can be withdrawn
                    (available: {formatCurrency(winningsBalance)}); deposits and bonus can be used for tournament entries.
                  </p>
                  <div className="space-y-1.5">
                    <Label>Name as on payout account *</Label>
                    <Input
                      value={recipientName}
                      onChange={e => setRecipientName(e.target.value.slice(0, 100))}
                      placeholder="Enter your full name"
                    />
                    <p className="text-xs text-muted-foreground">Account email: {user?.email ?? 'Not available'}</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Amount</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                      <Input
                        type="number"
                        min={MIN_WITHDRAWAL}
                        step="1"
                        max={maxWithdrawableNow}
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        className="pl-7"
                      />
                    </div>
                    <p
                      className={`text-xs ${
                        exceedsBalance || belowMinimum || exceedsDailyAmountCap ? 'text-red-500' : 'text-muted-foreground'
                      }`}
                    >
                      Available to withdraw: {formatCurrency(maxWithdrawableNow)} · Minimum withdrawal: {formatCurrency(MIN_WITHDRAWAL)}
                      {exceedsBalance && ' — amount exceeds what you can withdraw'}
                      {belowMinimum && ` — amount is below the ${formatCurrency(MIN_WITHDRAWAL)} minimum`}
                      {exceedsDailyAmountCap && ` — amount exceeds your remaining daily cap of ${formatCurrency(dailyRemainingAmount)}`}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payout Method</Label>
                    <Select value={payoutMethod} onValueChange={v => setPayoutMethod(v as WalletPayoutMethod)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upi">UPI Transfer</SelectItem>
                        <SelectItem value="redeem_code">Google Play Redeem Code</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {requiresUpi && (
                    <div className="space-y-1.5">
                      <Label>UPI ID *</Label>
                      <Input
                        value={upiId}
                        onChange={e => setUpiId(e.target.value)}
                        placeholder="e.g. name@upi"
                      />
                      {missingUpi && <p className="text-xs text-red-500">UPI ID is required</p>}
                    </div>
                  )}
                  {isRedeemCode && (
                    <div className="space-y-1.5">
                      <Label>Gmail Address *</Label>
                      <Input
                        type="email"
                        value={gmail}
                        onChange={e => setGmail(e.target.value)}
                        placeholder="e.g. player@gmail.com"
                      />
                      {missingGmail && (
                        <p className="text-xs text-red-500">Gmail address is required to send the redeem code</p>
                      )}
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label>Note (optional)</Label>
                    <Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. bank details" />
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={handleSubmit} disabled={submitting || !canSubmit}>
                    {submitting ? 'Submitting...' : 'Submit Request'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      <Card className="mb-6 overflow-hidden rounded-3xl border-none bg-brand-gradient text-white shadow-brand">
        <CardContent className="flex items-center gap-4 p-6">
          <div>
            <p className="text-xs text-white/80">Current Balance</p>
            <p className="text-2xl font-bold">{formatCurrency(balance)}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-full bg-white/15 px-2.5 py-1">Deposit {formatCurrency(balanceRows?.[0]?.deposit_balance ?? 0)}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-1">Winnings {formatCurrency(winningsBalance)}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-1">Bonus {formatCurrency(balanceRows?.[0]?.bonus_balance ?? 0)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <WalletActivityChart data={dailyActivity ?? []} loading={dailyActivityLoading} />

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading transactions...</p>}
          {(transactions ?? []).map(t => (
            <div key={t.id} className="flex min-w-0 flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:p-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted">
                {['deposit', 'prize', 'refund', 'transfer_in', 'bonus', 'affiliate_reward'].includes(t.type) ? (
                  <ArrowDownCircle className="h-5 w-5 text-emerald-600" />
                ) : (
                  <ArrowUpCircle className="h-5 w-5 text-red-500" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium capitalize">
                  {t.type === 'transfer_out' ? 'Sent to player' : t.type === 'transfer_in' ? 'Received from player' : t.type.replace('_', ' ')}
                </p>
                <p className="truncate text-xs text-muted-foreground">{formatDate(t.created_at)}</p>
                {t.type === 'withdrawal' && t.payout_method && (
                  <p className="truncate text-xs text-muted-foreground">
                    {t.payout_method === 'redeem_code'
                      ? `Google Play Redeem Code · ${t.gmail ?? ''}`
                      : `UPI Transfer · ${t.upi_id ?? ''}`}
                  </p>
                )}
                {t.type === 'deposit' && t.deposit_method === 'manual_upi' && (
                  <p className="truncate text-xs text-muted-foreground">
                    Manual UPI · UTR {t.utr_number ?? 'n/a'} · to {t.upi_id ?? 'n/a'}
                  </p>
                )}
                {t.type === 'deposit' && t.deposit_method === 'gateway' && (
                  <p className="truncate text-xs text-muted-foreground">Payment Gateway · Auto-credited</p>
                )}
                {t.type === 'deposit' && !t.deposit_method && t.upi_id && (
                  <p className="truncate text-xs text-muted-foreground">Paid via UPI · {t.upi_id}</p>
                )}
                {t.type === 'withdrawal' && t.status === 'approved' && t.redeem_code && (
                  <p className="break-all text-xs font-medium text-emerald-600">Redeem code: {t.redeem_code}</p>
                )}
                {(t.type === 'transfer_out' || t.type === 'transfer_in') && (
                  <p className="truncate text-xs text-muted-foreground">
                    {t.type === 'transfer_out' ? 'To' : 'From'} {t.counterparty_username ?? 'player'}
                    {t.type === 'transfer_out' && t.display_fee_amount ? ` · Fee ${formatCurrency(t.display_fee_amount)}` : ''}
                  </p>
                )}
              </div>
              <div className="ml-auto min-w-[5.5rem] shrink-0 text-right">
                <p className="text-sm font-semibold">{formatCurrency(t.amount)}</p>
                <StatusBadge status={t.status} />
                {t.type === 'withdrawal' && t.status === 'pending' && isWithinCancelWindow(t.cancellable_until) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-1 h-6 gap-1 px-1.5 text-xs text-red-500 hover:text-red-600"
                    disabled={cancelling}
                    onClick={() => handleCancel(t.id)}
                  >
                    <XCircle className="h-3 w-3" /> Cancel
                  </Button>
                )}
                {t.type === 'transfer_out' && t.status === 'pending' && isWithinCancelWindow(t.cancellable_until) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-1 h-6 gap-1 px-1.5 text-xs text-red-500 hover:text-red-600"
                    disabled={cancellingTransfer}
                    onClick={() => handleCancelTransfer(t.id)}
                  >
                    <XCircle className="h-3 w-3" /> Cancel
                  </Button>
                )}
              </div>
            </div>
          ))}
          {transactions?.length === 0 && !loading && (
            <p className="p-6 text-sm text-muted-foreground">No transactions yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-center">
        <PlatformTermsDialog
          trigger={
            <button className="text-xs text-muted-foreground underline underline-offset-2">
              Platform Terms &amp; Responsible Play
            </button>
          }
        />
      </div>
    </div>
  );
}
