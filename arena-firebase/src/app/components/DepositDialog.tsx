import { useEffect, useRef, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { QRCodeSVG } from 'qrcode.react';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import reserveDepositUpi from '@/actions/reserveDepositUpi';
import reserveDepositGateway from '@/actions/reserveDepositGateway';
import createDepositRequest from '@/actions/createDepositRequest';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { formatCurrency } from '@/app/lib/format';
import {
  MIN_DEPOSIT,
  MAX_DEPOSIT,
  DEPOSIT_SESSION_MINUTES,
  calcPlatformFee,
  calcDisplayFee,
  calcNetAmount,
} from '@/app/lib/walletRules';
import { CheckCircle2, Clock3, Download, Loader2, TimerOff } from 'lucide-react';
import { toast } from 'sonner';
import type { DepositModeSetting } from '@/app/lib/types';

type Step = 'amount' | 'pay' | 'done';

// Deep-link URI schemes for the most common Indian UPI apps. Each opens the
// respective app pre-filled with the payee, amount, and note, falling back
// gracefully to the generic upi:// intent (rendered as the QR code) if the
// specific app isn't installed on the device.
const PAY_APPS: { label: string; scheme: string }[] = [
  { label: 'GPay', scheme: 'tez://upi/pay' },
  { label: 'PhonePe', scheme: 'phonepe://pay' },
  { label: 'Paytm', scheme: 'paytmmp://pay' },
  { label: 'BHIM UPI', scheme: 'upi://pay' },
];

function useCountdown(expiresAt: number | null) {
  const [remainingMs, setRemainingMs] = useState(expiresAt ? expiresAt - Date.now() : 0);
  useEffect(() => {
    if (!expiresAt) return;
    setRemainingMs(expiresAt - Date.now());
    const id = window.setInterval(() => {
      setRemainingMs(expiresAt - Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);
  return Math.max(0, remainingMs);
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function DepositDialog({
  playerId,
  onSuccess,
}: {
  playerId: number;
  onSuccess: () => void;
}) {
  const [modeRows] = useLoadAction(loadDepositModeSetting, [], {});
  const depositMode = ((modeRows as DepositModeSetting[] | undefined)?.[0]?.deposit_mode) ?? 'manual_upi';
  const [selectedMethod, setSelectedMethod] = useState<'manual_upi' | 'gateway'>('manual_upi');
  const isManualUpi = depositMode === 'manual_upi' || (depositMode === 'both' && selectedMethod === 'manual_upi');

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('amount');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerUpiId, setPayerUpiId] = useState('');
  const [clientRef, setClientRef] = useState('');
  const [assignedUpi, setAssignedUpi] = useState('');
  const [assignedQrImageUrl, setAssignedQrImageUrl] = useState('');
  const [gatewayId, setGatewayId] = useState<number | null>(null);
  const [creditedAmount, setCreditedAmount] = useState(0);
  const [pendingSubmission, setPendingSubmission] = useState(false);
  const [reserving, setReserving] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const qrContainerRef = useRef<HTMLDivElement>(null);

  const [reserveUpi] = useMutateAction(reserveDepositUpi);
  const [reserveGateway] = useMutateAction(reserveDepositGateway);
  const [createDeposit, submitting] = useMutateAction(createDepositRequest);

  const remainingMs = useCountdown(step === 'pay' && isManualUpi ? sessionExpiresAt : null);
  const sessionExpired = step === 'pay' && isManualUpi && sessionExpiresAt !== null && remainingMs <= 0;

  const amountValue = Number(amount) || 0;
  const validAmount = amountValue >= MIN_DEPOSIT && amountValue <= MAX_DEPOSIT;
  const displayFee = isManualUpi ? 0 : calcDisplayFee(amountValue);
  const missingUtr = isManualUpi && utrNumber.trim().length < 4;
  const missingPayerUpiId = isManualUpi && !/^[\w.\-]{2,256}@[\w]{2,64}$/.test(payerUpiId.trim());

  const reset = () => {
    setStep('amount');
    setAmount('');
    setSelectedMethod('manual_upi');
    setNote('');
    setUtrNumber('');
    setPayerUpiId('');
    setClientRef('');
    setAssignedUpi('');
    setAssignedQrImageUrl('');
    setGatewayId(null);
    setCreditedAmount(0);
    setPendingSubmission(false);
    setSessionExpiresAt(null);
  };

  const startPayment = async () => {
    if (depositMode === 'disabled') {
      toast.error('Deposits are currently disabled. Ask the administrator to enable a verified payment method.');
      return;
    }
    if (!validAmount) {
      toast.error(`Enter an amount between ${formatCurrency(MIN_DEPOSIT)} and ${formatCurrency(MAX_DEPOSIT)}.`);
      return;
    }
    setReserving(true);
    try {
      const ref = `dep_${playerId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setClientRef(ref);
      if (isManualUpi) {
        const rows = await reserveUpi({});
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row?.upi_id) {
          toast.error('No UPI ID is available right now. Please try again shortly.');
          return;
        }
        setAssignedUpi(row.upi_id);
        setAssignedQrImageUrl(typeof row.qr_image_url === 'string' ? row.qr_image_url : '');
        setGatewayId(null);
        setSessionExpiresAt(Date.now() + DEPOSIT_SESSION_MINUTES * 60 * 1000);
        setStep('pay');
        return;
      }

      // Create the pending wallet deposit on the server before opening ZapUPI.
      // The browser redirect is not payment proof; only the verified webhook credits the wallet.
      const gatewayRows = await reserveGateway({});
      const gateway = Array.isArray(gatewayRows) ? gatewayRows[0] : null;
      if (!gateway?.id) throw new Error('ZapUPI is not configured as an active deposit gateway.');
      setGatewayId(gateway.id);
      const created = await createDeposit({
        playerId,
        amount: amountValue,
        referenceNote: note || null,
        upiId: null,
        paymentGatewayId: gateway.id,
        clientRef: ref,
        isManualUpi: false,
        payerUpiId: null,
        utrNumber: null,
        feeAmount: calcPlatformFee(amountValue),
        displayFeeAmount: calcDisplayFee(amountValue),
        netAmount: calcNetAmount(amountValue),
        sessionExpiresAt: null,
      });
      const deposit = Array.isArray(created) ? created[0] : null;
      if (!deposit?.checkoutUrl || !String(deposit.checkoutUrl).startsWith('https://pay.zapupi.com/')) {
        throw new Error('ZapUPI did not return a valid checkout link. No payment was started.');
      }
      setCreditedAmount(Number(deposit.amount ?? amountValue));
      setPendingSubmission(true);
      onSuccess();
      window.location.assign(deposit.checkoutUrl);
    } catch (err: unknown) {
      toast.error(err instanceof Error
        ? `Deposit service unavailable: ${err.message}`
        : 'Deposit service unavailable. Do not transfer money until the administrator fixes it.');
    } finally {
      setReserving(false);
    }
  };

  const confirmPayment = async () => {
    if (isManualUpi && (missingUtr || missingPayerUpiId)) {
      toast.error('Enter your UTR and the UPI ID used to make the payment.');
      return;
    }
    if (isManualUpi && sessionExpired) {
      toast.error('This payment session has expired. Please start again.');
      return;
    }
    try {
      const rows = await createDeposit({
        playerId,
        amount: amountValue,
        referenceNote: note || null,
        upiId: isManualUpi ? assignedUpi : null,
        paymentGatewayId: gatewayId,
        clientRef,
        isManualUpi,
        payerUpiId: isManualUpi ? payerUpiId.trim() : null,
        utrNumber: isManualUpi ? utrNumber.trim() : null,
        feeAmount: calcPlatformFee(amountValue),
        displayFeeAmount: calcDisplayFee(amountValue),
        netAmount: calcNetAmount(amountValue),
        sessionExpiresAt: isManualUpi && sessionExpiresAt ? new Date(sessionExpiresAt).toISOString() : null,
      });
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) {
        toast.error('Could not submit deposit. Please try again or contact support.');
        return;
      }
      setCreditedAmount(Number(row.amount ?? amountValue));
      setPendingSubmission(row.status === 'pending');
      setStep('done');
      onSuccess();
    } catch (err: unknown) {
      toast.error(err instanceof Error
        ? `Deposit request was not recorded: ${err.message}. Keep your UTR and contact the administrator.`
        : 'Deposit request was not recorded. Keep your UTR and contact the administrator.');
    }
  };

  const downloadQrCode = () => {
    const svg = qrContainerRef.current?.querySelector('svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const image = new Image();
    image.onload = () => {
      const padding = 24;
      const canvas = document.createElement('canvas');
      canvas.width = image.width + padding * 2;
      canvas.height = image.height + padding * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, padding, padding);
      }
      URL.revokeObjectURL(svgUrl);
      canvas.toBlob(blob => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `arena-deposit-qr-${clientRef || Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    };
    image.src = svgUrl;
  };

  const upiIntentUrl = (scheme: string) =>
    `${scheme}?pa=${encodeURIComponent(assignedUpi)}&am=${amountValue.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note || 'Arena wallet deposit')}&tr=${encodeURIComponent(clientRef || 'arena-deposit')}`;

  return (
    <Dialog
      open={open}
      onOpenChange={o => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={depositMode === 'disabled'}>Add Money</Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-1.5rem)] p-4 sm:p-6">
        {step === 'amount' && (
          <>
            <DialogHeader>
              <DialogTitle>Add Money</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Amount</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                  <Input
                    type="number"
                    min={MIN_DEPOSIT}
                    max={MAX_DEPOSIT}
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="pl-7"
                    placeholder="e.g. 500"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Min {formatCurrency(MIN_DEPOSIT)} · Max {formatCurrency(MAX_DEPOSIT)} per deposit
                </p>
                {validAmount && displayFee > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Includes a {formatCurrency(displayFee)} processing fee (0.5%)
                  </p>
                )}
              </div>
              {depositMode === 'both' && (
                <div className="space-y-2">
                  <Label>Choose payment method</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" variant={selectedMethod === 'manual_upi' ? 'default' : 'outline'} onClick={() => setSelectedMethod('manual_upi')}>
                      Manual UPI
                    </Button>
                    <Button type="button" variant={selectedMethod === 'gateway' ? 'default' : 'outline'} onClick={() => setSelectedMethod('gateway')}>
                      ZapUPI Gateway
                    </Button>
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Note (optional)</Label>
                <Input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. tournament entry" />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={startPayment} disabled={!validAmount || reserving}>
                {reserving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing...
                  </>
                ) : (
                  'Continue'
                )}
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 'pay' && isManualUpi && (
          <>
            <DialogHeader>
              <DialogTitle>Scan & Pay</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center gap-4 py-2">
              <div
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  sessionExpired ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {sessionExpired ? <TimerOff className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                {sessionExpired ? 'Session expired' : `Expires in ${formatCountdown(remainingMs)}`}
              </div>
              {assignedQrImageUrl && (
                <div className={`space-y-2 text-center ${sessionExpired ? 'opacity-30' : ''}`}>
                  <p className="text-xs font-medium text-muted-foreground">Admin-uploaded UPI QR</p>
                  <div className="rounded-xl border border-border bg-white p-3">
                    <img src={assignedQrImageUrl} alt="Admin uploaded UPI payment QR" className="mx-auto max-h-52 max-w-full object-contain" />
                  </div>
                  <p className="max-w-xs text-xs text-muted-foreground">If this QR does not fill the amount automatically, enter the amount shown before paying.</p>
                </div>
              )}
              <div
                ref={qrContainerRef}
                className={`rounded-xl border border-border bg-white p-4 ${sessionExpired ? 'opacity-30' : ''}`}
              >
                <QRCodeSVG value={upiIntentUrl('upi://pay')} size={180} />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadQrCode}
                disabled={sessionExpired}
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Download QR code
              </Button>
              <p className="text-sm font-medium">{assignedUpi}</p>
              <p className="text-center text-sm text-muted-foreground">
                Scan this QR code or pay directly with an app below for{' '}
                <span className="font-semibold">{formatCurrency(amountValue)}</span>.
              </p>
              <div className="grid w-full grid-cols-4 gap-2">
                {PAY_APPS.map(app => (
                  <a
                    key={app.label}
                    href={upiIntentUrl(app.scheme)}
                    className={`flex flex-col items-center gap-1 rounded-lg border border-border py-2 text-[11px] font-medium hover:bg-accent ${
                      sessionExpired ? 'pointer-events-none opacity-40' : ''
                    }`}
                  >
                    {app.label}
                  </a>
                ))}
              </div>
              <div className="w-full space-y-1.5 text-left">
                <Label>UTR / Reference Number *</Label>
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                  <Input
                    value={utrNumber}
                    onChange={e => setUtrNumber(e.target.value.replace(/\s/g, '').slice(0, 64))}
                    placeholder="12-digit UTR from your payment app"
                    className="min-w-0 w-full"
                    disabled={sessionExpired}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Enter the reference shown in your payment app. It is not verified automatically; the admin checks the actual payment before crediting your wallet.
                </p>
              </div>
              <div className="w-full space-y-1.5 text-left">
                <Label>Paid from UPI ID *</Label>
                <Input
                  value={payerUpiId}
                  onChange={e => setPayerUpiId(e.target.value.trim().slice(0, 128))}
                  placeholder="name@bank"
                  autoComplete="off"
                  disabled={sessionExpired}
                />
              </div>
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              <Button
                onClick={confirmPayment}
                disabled={submitting || missingUtr || missingPayerUpiId || sessionExpired}
                className="w-full"
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...
                  </>
                ) : (
                  'Submit for approval'
                )}
              </Button>
              <Button variant="ghost" onClick={() => setStep('amount')} disabled={submitting} className="w-full">
                Back
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 'pay' && !isManualUpi && (
          <>
            <DialogHeader>
              <DialogTitle>Checkout</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center gap-4 py-2 text-center">
              <p className="text-sm text-muted-foreground">
                Secure checkout for the selected gateway is not enabled yet. Please contact the administrator or use Manual UPI if it is available.
                Do not send money using an unverified payment flow.
              </p>
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              <Button variant="ghost" onClick={() => setStep('amount')} disabled={submitting} className="w-full">
                Back
              </Button>
            </DialogFooter>
          </>
        )}

        {step === 'done' && (
          <>
            <DialogHeader>
              <DialogTitle>{pendingSubmission ? 'Deposit Submitted' : 'Deposit Successful'}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              {pendingSubmission ? (
                <>
                  <Clock3 className="h-12 w-12 text-amber-500" />
                  <p className="text-lg font-semibold">{formatCurrency(creditedAmount)} submitted</p>
                  <p className="text-sm text-muted-foreground">
                    Waiting for admin approval. UTR: {utrNumber || '-'}. Your wallet will be credited once approved.
                  </p>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                  <p className="text-lg font-semibold">{formatCurrency(creditedAmount)} credited</p>
                  <p className="text-sm text-muted-foreground">Your wallet has been updated instantly.</p>
                </>
              )}
            </div>
            <DialogFooter>
              <Button
                className="w-full"
                onClick={() => {
                  setOpen(false);
                  reset();
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
