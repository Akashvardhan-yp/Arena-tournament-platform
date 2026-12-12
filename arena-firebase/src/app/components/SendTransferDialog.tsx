import { useMemo, useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import findTransferRecipient from '@/actions/findTransferRecipient';
import createTransferRequest from '@/actions/createTransferRequest';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/app/lib/format';
import {
  calcDisplayFee,
  calcPlatformFee,
  MIN_TRANSFER_AMOUNT,
  MIN_WALLET_BALANCE_AFTER_TRANSFER,
} from '@/app/lib/walletRules';
import { Send, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function SendTransferDialog({
  playerId,
  balance,
  onSuccess,
}: {
  playerId: number;
  balance: number;
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [recipient, setRecipient] = useState<{ id: number; username: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');

  const [findRecipient] = useMutateAction(findTransferRecipient);
  const [sendTransfer, sending] = useMutateAction(createTransferRequest);

  const amountValue = Number(amount) || 0;
  const feeAmount = useMemo(() => calcPlatformFee(amountValue), [amountValue]);
  const displayFeeAmount = useMemo(() => calcDisplayFee(amountValue), [amountValue]);
  const netAmount = amountValue;
  const totalDebit = Math.round((amountValue + feeAmount) * 100) / 100;
  const maxSendableNow = Math.max(0, balance - MIN_WALLET_BALANCE_AFTER_TRANSFER);

  const belowMinimum = amountValue > 0 && amountValue < MIN_TRANSFER_AMOUNT;
  const exceedsBalance = totalDebit > maxSendableNow;
  const canSubmit = !!recipient && amountValue > 0 && !belowMinimum && !exceedsBalance;

  const reset = () => {
    setUsername('');
    setAmount('');
    setNote('');
    setRecipient(null);
    setCheckError('');
  };

  const handleCheckUsername = async () => {
    const trimmed = username.trim();
    if (!trimmed) return;
    setChecking(true);
    setCheckError('');
    setRecipient(null);
    try {
      const rows = (await findRecipient({ username: trimmed, senderPlayerId: playerId })) as
        | { id: number; username: string }[]
        | undefined;
      if (!rows || rows.length === 0) {
        setCheckError('No active player found with that username.');
      } else if (rows.length > 1) {
        setCheckError('Multiple players share that username. Ask them to confirm their exact profile.');
      } else {
        setRecipient(rows[0]);
      }
    } catch {
      setCheckError('Failed to look up that username.');
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async () => {
    if (!recipient) return;
    if (belowMinimum) {
      toast.error(`Minimum transfer amount is ${formatCurrency(MIN_TRANSFER_AMOUNT)}.`);
      return;
    }
    if (exceedsBalance) {
      toast.error(`You must keep at least ${formatCurrency(MIN_WALLET_BALANCE_AFTER_TRANSFER)} in your wallet after the transfer and fee.`);
      return;
    }
    try {
      await sendTransfer({
        senderPlayerId: playerId,
        recipientPlayerId: recipient.id,
        recipientUsername: recipient.username,
        amount: amountValue,
        totalDebit,
        feeAmount,
        displayFeeAmount,
        netAmount,
        note: note || null,
      });
      toast.success(`Sent ${formatCurrency(amountValue)} to ${recipient.username}. Cancellable for the next 5 hours.`);
      setOpen(false);
      reset();
      onSuccess();
    } catch {
      toast.error('Failed to send transfer.');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={o => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Send className="mr-1.5 h-4 w-4" /> Send to Player
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1.5rem)] p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Send to Player</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Transfers stay cancellable for 5 hours before they complete. A 0.5% platform fee applies, and at least{' '}
            {formatCurrency(MIN_WALLET_BALANCE_AFTER_TRANSFER)} must always remain in your wallet.
          </p>

          <div className="space-y-1.5">
            <Label>Recipient username</Label>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <Input
                value={username}
                onChange={e => {
                  setUsername(e.target.value);
                  setRecipient(null);
                  setCheckError('');
                }}
                placeholder="e.g. proGamer99"
                className="min-w-0 w-full"
              />
              <Button type="button" className="w-full shrink-0 sm:w-auto" variant="secondary" disabled={checking || !username.trim()} onClick={handleCheckUsername}>
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
              </Button>
            </div>
            {recipient && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Sending to {recipient.username}
              </p>
            )}
            {checkError && <p className="text-xs text-red-500">{checkError}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
              <Input
                type="number"
                min={MIN_TRANSFER_AMOUNT}
                step="1"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                className="pl-7"
              />
            </div>
            <p className={`text-xs ${exceedsBalance || belowMinimum ? 'text-red-500' : 'text-muted-foreground'}`}>
              Available to send: {formatCurrency(maxSendableNow)} · Minimum: {formatCurrency(MIN_TRANSFER_AMOUNT)}
              {exceedsBalance && ' — amount + fee exceeds what you can send'}
              {belowMinimum && ` — below the ${formatCurrency(MIN_TRANSFER_AMOUNT)} minimum`}
            </p>
          </div>

          {amountValue > 0 && (
            <div className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
              <div className="flex min-w-0 justify-between gap-3 text-muted-foreground">
                <span>Amount</span>
                <span>{formatCurrency(amountValue)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Platform fee (0.5%)</span>
                <span>{formatCurrency(displayFeeAmount)}</span>
              </div>
              <div className="flex min-w-0 justify-between gap-3 font-semibold">
                <span>Total deducted</span>
                <span>{formatCurrency(totalDebit)}</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Note (optional)</Label>
            <Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. for the tournament entry" />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={sending || !canSubmit}>
            {sending ? 'Sending...' : 'Send'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
