import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { QRCodeSVG } from 'qrcode.react';
import loadCouponBrands from '@/actions/loadCouponBrands';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import loadWalletBalance from '@/actions/loadWalletBalance';
import reserveDepositUpi from '@/actions/reserveDepositUpi';
import reserveDepositGateway from '@/actions/reserveDepositGateway';
import purchaseCouponWithCoins from '@/actions/purchaseCouponWithCoins';
import purchaseCouponWithWallet from '@/actions/purchaseCouponWithWallet';
import purchaseCouponWithPayment from '@/actions/purchaseCouponWithPayment';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatCoins } from '@/app/lib/format';
import { ArrowLeft, CheckCircle2, Clock3, Coins, Loader2, Wallet as WalletIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { CouponBrand, DepositModeSetting } from '@/app/lib/types';

type PayMethod = 'coins' | 'wallet' | 'payment';
type Step = 'form' | 'pay' | 'done';

export default function CouponCheckout() {
  const { brandId } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');

  const [brands]: [CouponBrand[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadCouponBrands, [], {});
  const brand = (brands ?? []).find(b => String(b.id) === brandId) ?? null;

  const [modeRows] = useLoadAction(loadDepositModeSetting, [], {});
  const depositMode = ((modeRows as DepositModeSetting[] | undefined)?.[0]?.deposit_mode) ?? 'gateway';
  const isManualUpi = depositMode === 'manual_upi';

  const [balanceRows] = useLoadAction(loadWalletBalance, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const walletBalance = balanceRows?.[0]?.balance ?? 0;

  const [amount, setAmount] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [method, setMethod] = useState<PayMethod>('coins');
  const [step, setStep] = useState<Step>('form');
  const [payerUpiId, setPayerUpiId] = useState('');
  const [assignedUpi, setAssignedUpi] = useState('');
  const [gatewayId, setGatewayId] = useState<number | null>(null);
  const [clientRef, setClientRef] = useState('');
  const [reserving, setReserving] = useState(false);
  const [resultStatus, setResultStatus] = useState<'processing' | 'pending'>('processing');

  const [reserveUpi] = useMutateAction(reserveDepositUpi);
  const [reserveGateway] = useMutateAction(reserveDepositGateway);
  const [buyWithCoins, buyingCoins] = useMutateAction(purchaseCouponWithCoins);
  const [buyWithWallet, buyingWallet] = useMutateAction(purchaseCouponWithWallet);
  const [buyWithPayment, buyingPayment] = useMutateAction(purchaseCouponWithPayment);

  if (!brand) {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        <Button variant="ghost" onClick={() => navigate('/shop/coupons')} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        <p className="text-sm text-muted-foreground">Loading brand...</p>
      </div>
    );
  }

  const amountValue = Number(amount) || 0;
  const validAmount =
    amountValue > 0 && amountValue % 10 === 0 && amountValue >= brand.min_amount && amountValue <= brand.max_amount;
  const coinsRequired = Math.round(amountValue * (brand.coins_per_ten_rupees / 10));
  const cashRequiredCoinsMethod = 1;
  const paymentAmount = Math.round(amountValue * (1 - brand.discount_percent / 100) * 100) / 100;
  const missingPayerUpi = method === 'payment' && isManualUpi && !payerUpiId.trim();

  const startPurchase = async () => {
    if (!profile) return;
    if (!validAmount) {
      toast.error(`Enter a multiple of ₹10 between ${formatCurrency(brand.min_amount)} and ${formatCurrency(brand.max_amount)}.`);
      return;
    }
    if (!email.trim()) {
      toast.error('Delivery email is required.');
      return;
    }

    if (method === 'coins') {
      if (walletBalance < cashRequiredCoinsMethod) {
        toast.error('You need at least ₹1 wallet balance for this option.');
        return;
      }
      try {
        const ref = `cpn_${profile.id}_${brand.id}_${Date.now()}`;
        const rows = await buyWithCoins({
          playerId: profile.id,
          brandId: brand.id,
          faceAmount: amountValue,
          deliveryEmail: email.trim(),
          clientRef: ref,
        });
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row?.success) {
          toast.error('Purchase failed. Check your coin balance and wallet balance and try again.');
          return;
        }
        setResultStatus('processing');
        setStep('done');
      } catch {
        toast.error('Failed to purchase coupon.');
      }
      return;
    }

    if (method === 'wallet') {
      if (walletBalance < paymentAmount) {
        toast.error('Insufficient wallet balance for this coupon.');
        return;
      }
      try {
        const ref = `cpn_${profile.id}_${brand.id}_${Date.now()}`;
        const rows = await buyWithWallet({
          playerId: profile.id,
          brandId: brand.id,
          faceAmount: amountValue,
          deliveryEmail: email.trim(),
          clientRef: ref,
        });
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row?.success) {
          toast.error('Purchase failed. Check your wallet balance and try again.');
          return;
        }
        setResultStatus('processing');
        setStep('done');
      } catch {
        toast.error('Failed to purchase coupon.');
      }
      return;
    }

    setReserving(true);
    try {
      if (isManualUpi) {
        const rows = await reserveUpi({});
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row?.upi_id) {
          toast.error('No UPI ID is available right now. Please try again shortly.');
          return;
        }
        setAssignedUpi(row.upi_id);
        setGatewayId(null);
      } else {
        const gatewayRows = await reserveGateway({});
        const gatewayRow = Array.isArray(gatewayRows) ? gatewayRows[0] : null;
        setGatewayId(gatewayRow?.id ?? null);
        setAssignedUpi('');
      }
      setClientRef(`cpn_${profile.id}_${brand.id}_${Date.now()}`);
      setStep('pay');
    } catch {
      toast.error('Failed to prepare payment.');
    } finally {
      setReserving(false);
    }
  };

  const confirmPayment = async () => {
    if (!profile) return;
    if (missingPayerUpi) {
      toast.error('Enter the UPI ID you paid from.');
      return;
    }
    try {
      const rows = await buyWithPayment({
        playerId: profile.id,
        brandId: brand.id,
        faceAmount: amountValue,
        deliveryEmail: email.trim(),
        clientRef,
        upiId: isManualUpi ? assignedUpi : null,
        paymentGatewayId: gatewayId,
        isManualUpi,
        payerUpiId: isManualUpi ? payerUpiId.trim() : null,
      });
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row?.success) {
        toast.error('Purchase failed. Please try again.');
        return;
      }
      setResultStatus(row.payment_status === 'pending' ? 'pending' : 'processing');
      setStep('done');
    } catch {
      toast.error('Failed to submit payment.');
    }
  };

  return (
    <div className="mx-auto max-w-lg p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/coupons')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back
      </Button>

      {step === 'form' && (
        <>
          <PageHeader
            title={`${brand.name} Coupon`}
            description={`${brand.discount_percent}% off face value · min ${formatCurrency(brand.min_amount)} · max ${formatCurrency(brand.max_amount)}`}
          />
          <Card className="mb-4">
            <CardContent className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label>Coupon amount (multiples of ₹10)</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                  <Input
                    type="number"
                    step={10}
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="pl-7"
                    placeholder="e.g. 100"
                  />
                </div>
                {!validAmount && amount !== '' && (
                  <p className="text-xs text-red-500">Enter a multiple of ₹10 within the allowed range.</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Delivery email</Label>
                <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>

              <div className="space-y-2">
                <Label>Payment method</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setMethod('coins')}
                    className={`rounded-xl border p-3 text-left transition-colors ${method === 'coins' ? 'border-primary bg-primary/5' : 'border-border'}`}
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Coins className="h-4 w-4 text-amber-500" /> ₹1 + Quest Coins
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {validAmount ? `${formatCoins(coinsRequired)} + ₹1` : 'Enter an amount to see cost'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('wallet')}
                    className={`rounded-xl border p-3 text-left transition-colors ${method === 'wallet' ? 'border-primary bg-primary/5' : 'border-border'}`}
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <WalletIcon className="h-4 w-4 text-primary" /> Wallet Balance
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {validAmount ? `Pay ${formatCurrency(paymentAmount)}` : 'Enter an amount to see cost'} · Balance: {formatCurrency(walletBalance)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('payment')}
                    className={`rounded-xl border p-3 text-left transition-colors ${method === 'payment' ? 'border-primary bg-primary/5' : 'border-border'}`}
                  >
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <WalletIcon className="h-4 w-4 text-primary" /> UPI / Payment
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {validAmount ? `Pay ${formatCurrency(paymentAmount)}` : 'Enter an amount to see cost'}
                    </p>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
          <Button
            className="w-full"
            disabled={!validAmount || !profile || buyingCoins || buyingWallet || reserving}
            onClick={startPurchase}
          >
            {buyingCoins || buyingWallet || reserving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...
              </>
            ) : method === 'coins' || method === 'wallet' ? (
              'Buy Coupon'
            ) : (
              'Continue to Payment'
            )}
          </Button>
        </>
      )}

      {step === 'pay' && isManualUpi && (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6">
            <h2 className="text-lg font-semibold">Scan & Pay</h2>
            <div className="rounded-xl border border-border bg-white p-4">
              <QRCodeSVG value={`upi://pay?pa=${encodeURIComponent(assignedUpi)}&am=${paymentAmount}&cu=INR`} size={180} />
            </div>
            <p className="text-sm font-medium">{assignedUpi}</p>
            <p className="text-center text-sm text-muted-foreground">
              Pay <span className="font-semibold">{formatCurrency(paymentAmount)}</span> then enter the UPI ID you paid from.
            </p>
            <div className="w-full space-y-1.5 text-left">
              <Label>UPI ID you paid from *</Label>
              <Input value={payerUpiId} onChange={e => setPayerUpiId(e.target.value)} placeholder="e.g. yourname@upi" />
            </div>
            <Button className="w-full" onClick={confirmPayment} disabled={buyingPayment || missingPayerUpi}>
              {buyingPayment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...
                </>
              ) : (
                "I've completed the payment"
              )}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep('form')} disabled={buyingPayment}>
              Back
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'pay' && !isManualUpi && (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            <h2 className="text-lg font-semibold">Checkout</h2>
            <p className="text-sm text-muted-foreground">
              Confirm to pay <span className="font-semibold">{formatCurrency(paymentAmount)}</span> through the payment gateway.
            </p>
            <Button className="w-full" onClick={confirmPayment} disabled={buyingPayment}>
              {buyingPayment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Confirming...
                </>
              ) : (
                "I've completed the payment"
              )}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep('form')} disabled={buyingPayment}>
              Back
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'done' && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            {resultStatus === 'pending' ? (
              <>
                <Clock3 className="h-12 w-12 text-amber-500" />
                <p className="text-lg font-semibold">Payment submitted</p>
                <p className="text-sm text-muted-foreground">
                  Awaiting admin approval. Your coupon will be prepared once approved.
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                <p className="text-lg font-semibold">Order placed!</p>
                <p className="text-sm text-muted-foreground">
                  We're preparing your {brand.name} coupon. You'll be notified once the code is ready.
                </p>
              </>
            )}
            <Badge variant="outline" className="mt-1">
              Delivering to {email}
            </Badge>
            <div className="mt-4 flex w-full gap-2">
              <Button variant="outline" className="flex-1" onClick={() => navigate('/shop/coupons')}>
                Back to Shop
              </Button>
              <Button className="flex-1" onClick={() => navigate('/shop/my-coupons')}>
                View My Coupons
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
