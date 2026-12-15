import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllWalletRequests from '@/actions/loadAllWalletRequests';
import reviewWalletRequest from '@/actions/reviewWalletRequest';
import loadDailyQuestClaims from '@/actions/loadDailyQuestClaims';
import reviewDailyQuestClaim from '@/actions/reviewDailyQuestClaim';
import loadPendingDeposits from '@/actions/loadPendingDeposits';
import reviewDepositRequest from '@/actions/reviewDepositRequest';
import recordCashDeposit from '@/actions/recordCashDeposit';
import MonthlyDepositReportTab from '@/app/pages/admin/wallet/MonthlyDepositReportTab';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import type { WalletTransaction } from '@/app/lib/types';

const STATUS_OPTIONS = ['pending', 'approved', 'rejected', 'all'];

export default function AdminWallet() {
  const [status, setStatus] = useState('pending');
  const [requests, loading, requestsError, refresh]: [WalletTransaction[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllWalletRequests, [], { status: status === 'all' ? null : status });
  const [review] = useMutateAction(reviewWalletRequest);

  const [depositStatus, setDepositStatus] = useState('pending');
  const [pendingDeposits, depositsLoading, depositsError, refreshDeposits]: [
    WalletTransaction[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadPendingDeposits, [], { status: depositStatus === 'all' ? null : depositStatus });
  const [reviewDeposit] = useMutateAction(reviewDepositRequest);

  const [questClaims, questClaimsLoading, questClaimsError, refreshQuestClaims] =
    useLoadAction(loadDailyQuestClaims, [], { status: 'pending' });
  const [reviewQuestClaimAction] = useMutateAction(reviewDailyQuestClaim);

  const [redeemTarget, setRedeemTarget] = useState<WalletTransaction | null>(null);
  const [cashDialogOpen, setCashDialogOpen] = useState(false);
  const [cashPlayerEmail, setCashPlayerEmail] = useState('');
  const [cashAmount, setCashAmount] = useState('');
  const [cashReference, setCashReference] = useState('');
  const [recordCash, recordingCash] = useMutateAction(recordCashDeposit);
  const [redeemCode, setRedeemCode] = useState('');

  const handleRecordCash = async () => {
    if (!cashPlayerEmail.trim() || !cashAmount.trim() || cashReference.trim().length < 4) {
      toast.error('Enter the player email, amount and a receipt/reference number (at least 4 characters).');
      return;
    }
    try {
      await recordCash({
        playerEmail: cashPlayerEmail.trim().toLowerCase(),
        amount: Number(cashAmount),
        reference: cashReference.trim(),
      });
      toast.success('Cash received and wallet credited.');
      setCashDialogOpen(false);
      setCashPlayerEmail('');
      setCashAmount('');
      setCashReference('');
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not record cash deposit.');
    }
  };

  const handleReview = async (id: number, newStatus: 'approved' | 'rejected', redeemCodeValue?: string) => {
    try {
      await review({ id, status: newStatus, redeemCode: redeemCodeValue ?? null });
      toast.success(newStatus === 'approved' ? 'Withdrawal marked approved. Confirm the manual transfer was sent.' : 'Withdrawal rejected and the held amount returned.');
      refresh();
    } catch {
      toast.error('Failed to update request.');
    }
  };

  const handleReviewDeposit = async (id: number, newStatus: 'approved' | 'rejected') => {
    try {
      await reviewDeposit({ id, status: newStatus });
      toast.success(newStatus === 'approved' ? 'Deposit approved and credited.' : 'Deposit rejected.');
      refreshDeposits();
    } catch {
      toast.error('Failed to update deposit.');
    }
  };

  const handleReviewQuestClaim = async (id: string, newStatus: 'approved' | 'rejected') => {
    try {
      await reviewQuestClaimAction({ id, status: newStatus });
      toast.success(newStatus === 'approved'
        ? 'Verified and awarded 100 coins.'
        : 'Daily quest claim rejected.');
      refreshQuestClaims();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not review daily quest claim.');
    }
  };

  const openRedeemDialog = (r: WalletTransaction) => {
    setRedeemTarget(r);
    setRedeemCode('');
  };

  const confirmRedeemApprove = async () => {
    if (!redeemTarget || !redeemCode.trim()) return;
    await handleReview(redeemTarget.id, 'approved', redeemCode.trim());
    setRedeemTarget(null);
    setRedeemCode('');
  };

  const isRedeemWithdrawal = (r: WalletTransaction) => r.type === 'withdrawal' && r.payout_method === 'redeem_code';

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="Wallet Approvals" description="Review deposit and withdrawal requests." />
      <div className="flex justify-end">
        <Button onClick={() => setCashDialogOpen(true)}>Record Cash Received</Button>
      </div>
      <Dialog open={cashDialogOpen} onOpenChange={setCashDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Manual Cash Deposit</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Player account email</Label>
              <Input type="email" value={cashPlayerEmail} onChange={e => setCashPlayerEmail(e.target.value)} placeholder="player@example.com" />
            </div>
            <div className="space-y-1.5">
              <Label>Cash received (₹)</Label>
              <Input type="number" min="1" value={cashAmount} onChange={e => setCashAmount(e.target.value)} placeholder="500" />
            </div>
            <div className="space-y-1.5">
              <Label>Cash receipt / reference number</Label>
              <Input value={cashReference} onChange={e => setCashReference(e.target.value)} placeholder="e.g. CASH-20261215-001" />
            </div>
            <p className="text-xs text-muted-foreground">Use this only after physically receiving the cash. The server credits the wallet once and rejects duplicate receipt references.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCashDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleRecordCash} disabled={recordingCash}>Confirm cash received</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card className="mb-4 border-amber-500/30 bg-amber-500/5">
        <CardContent className="p-4 text-sm">
          <p className="font-semibold">Withdrawals are manual only</p>
          <p className="mt-1 text-xs text-muted-foreground">
            The app does not send UPI or bank payouts when you approve a request. First verify the player's details and send the transfer outside Arena League. Only then approve the request here. Rejecting it returns the held winnings to the player. Automatic gateway payouts are not connected.
          </p>
        </CardContent>
      </Card>

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">Withdrawals & Deposits</TabsTrigger>
          <TabsTrigger value="daily-quest">Daily Quest Claims</TabsTrigger>
          <TabsTrigger value="pending-deposits">Pending Deposits (Manual UPI)</TabsTrigger>
          <TabsTrigger value="monthly-report">Monthly Deposit Report</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="space-y-6">
          <div className="mt-2">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(s => (
                  <SelectItem key={s} value={s} className="capitalize">
                    {s === 'all' ? 'All' : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {requestsError && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">Wallet requests could not be loaded: {requestsError.message}</p>}
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {loading && <p className="p-6 text-sm text-muted-foreground">Loading requests...</p>}
              {(requests ?? []).map(r => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r.username} <span className="font-normal text-muted-foreground">({r.user_email})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.type.replace('_', ' ')} &middot; {formatDate(r.created_at)}
                      {r.type === 'withdrawal' && r.payout_method === 'redeem_code'
                        ? ` · Google Play Redeem Code · ${r.gmail ?? ''}`
                        : ''}
                      {r.type === 'withdrawal' && r.payout_method === 'upi' && r.upi_id ? ` · UPI: ${r.upi_id}` : ''}
                      {r.type === 'deposit' && r.deposit_method === 'manual_upi'
                        ? ` · Manual UPI (${r.status}) · UTR: ${r.utr_number ?? 'n/a'}`
                        : ''}
                      {r.type === 'deposit' && r.deposit_method === 'gateway' ? ' · Payment Gateway · Auto-credited' : ''}
                      {r.type === 'deposit' && !r.deposit_method && r.upi_id ? ` · Received on UPI: ${r.upi_id}` : ''}
                      {r.reference_note ? ` · ${r.reference_note}` : ''}
                    </p>
                    {r.type === 'withdrawal' && (
                      <p className="text-xs text-muted-foreground">
                        Matches since deposit: {r.matches_since_deposit ?? 0} / {r.required_matches ?? 0} · Eligible now:{' '}
                        {formatCurrency(r.max_withdrawable_now ?? 0)}
                      </p>
                    )}
                    {r.redeem_code && <p className="text-xs font-medium text-emerald-600">Code sent: {r.redeem_code}</p>}
                  </div>
                  <p className="text-sm font-bold">{formatCurrency(r.amount)}</p>
                  <StatusBadge status={r.status} />
                  {r.status === 'pending' && r.type === 'withdrawal' && (
                    <div className="flex gap-2">
                      <Button
                        size="icon"
                        variant="outline"
                        onClick={() => (isRedeemWithdrawal(r) ? openRedeemDialog(r) : handleReview(r.id, 'approved'))}
                      >
                        <Check className="h-4 w-4 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="outline" onClick={() => handleReview(r.id, 'rejected')}>
                        <X className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {requests?.length === 0 && !loading && <p className="p-6 text-sm text-muted-foreground">No requests found.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="daily-quest" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Players can request the 100-coin daily reward after meeting the displayed tasks. Verify the actual registrations and match-result records before approving; approval adds the coins once.
          </p>
          {questClaimsError && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">Daily quest claims could not be loaded: {questClaimsError.message}</p>}
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {questClaimsLoading && <p className="p-6 text-sm text-muted-foreground">Loading daily quest claims...</p>}
              {(questClaims ?? []).map((claim: any) => (
                <div key={claim.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {claim.username} <span className="font-normal text-muted-foreground">({claim.user_email})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {claim.quest_date} · Joins {claim.join_count}/5 · Top-3 {claim.win_count}/5 · Kills {claim.kill_count}/15
                    </p>
                  </div>
                  <StatusBadge status={claim.status} />
                  {claim.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button size="icon" variant="outline" onClick={() => handleReviewQuestClaim(String(claim.id), 'approved')}>
                        <Check className="h-4 w-4 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="outline" onClick={() => handleReviewQuestClaim(String(claim.id), 'rejected')}>
                        <X className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {questClaims?.length === 0 && !questClaimsLoading && <p className="p-6 text-sm text-muted-foreground">No daily quest claims awaiting review.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pending-deposits" className="space-y-6">
          <div className="mt-2">
            <Select value={depositStatus} onValueChange={setDepositStatus}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(s => (
                  <SelectItem key={s} value={s} className="capitalize">
                    {s === 'all' ? 'All' : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-muted-foreground">Manual UPI UTR numbers are customer-submitted references, not bank confirmation. Check the actual credit in the receiving bank or UPI account before approving any deposit. Never approve based only on a screenshot or UTR format.</p>
          {depositsError && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">Manual UPI deposits could not be loaded: {depositsError.message}</p>}
          <Card>
            <CardContent className="divide-y divide-border p-0">
              {depositsLoading && <p className="p-6 text-sm text-muted-foreground">Loading deposits...</p>}
              {(pendingDeposits ?? []).map(r => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r.username} <span className="font-normal text-muted-foreground">({r.user_email})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(r.created_at)} · UTR: {r.utr_number ?? 'n/a'} · Collection UPI:{' '}
                      {r.upi_id ?? 'n/a'}
                      {r.reference_note ? ` · ${r.reference_note}` : ''}
                    </p>
                  </div>
                  <p className="text-sm font-bold">{formatCurrency(r.amount)}</p>
                  <StatusBadge status={r.status} />
                  {r.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button size="icon" variant="outline" onClick={() => handleReviewDeposit(r.id, 'approved')}>
                        <Check className="h-4 w-4 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="outline" onClick={() => handleReviewDeposit(r.id, 'rejected')}>
                        <X className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {pendingDeposits?.length === 0 && !depositsLoading && (
                <p className="p-6 text-sm text-muted-foreground">No manual UPI deposits found.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly-report" className="space-y-6">
          <MonthlyDepositReportTab />
        </TabsContent>
      </Tabs>

      <Dialog open={!!redeemTarget} onOpenChange={o => !o && setRedeemTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Google Play Redeem Code</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Send the redeem code to <span className="font-medium">{redeemTarget?.gmail}</span> and record it here for
              reference.
            </p>
            <div className="space-y-1.5">
              <Label>Redeem Code *</Label>
              <Input value={redeemCode} onChange={e => setRedeemCode(e.target.value)} placeholder="e.g. XXXX-XXXX-XXXX" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={confirmRedeemApprove} disabled={!redeemCode.trim()}>
              Confirm & Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
