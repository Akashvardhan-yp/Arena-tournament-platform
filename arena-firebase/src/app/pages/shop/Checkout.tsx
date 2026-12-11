import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { QRCodeSVG } from 'qrcode.react';
import loadMyAddresses from '@/actions/loadMyAddresses';
import createAddress from '@/actions/createAddress';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import reserveDepositUpi from '@/actions/reserveDepositUpi';
import reserveDepositGateway from '@/actions/reserveDepositGateway';
import createStoreOrderWithPayment from '@/actions/createStoreOrderWithPayment';
import addStoreOrderItem from '@/actions/addStoreOrderItem';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useCart } from '@/app/lib/CartContext';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/app/lib/format';
import { ArrowLeft, CheckCircle2, Clock3, Loader2, MapPin, Plus, Wallet as WalletIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { DepositModeSetting, StoreAddress } from '@/app/lib/types';

type Step = 'form' | 'pay' | 'done';

const emptyAddress = { fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };

export default function Checkout() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { items, subtotal, clear } = useCart();

  const [addresses, , , refreshAddresses]: [StoreAddress[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyAddresses,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [createAddr, creatingAddr] = useMutateAction(createAddress);

  const [modeRows] = useLoadAction(loadDepositModeSetting, [], {});
  const depositMode = ((modeRows as DepositModeSetting[] | undefined)?.[0]?.deposit_mode) ?? 'gateway';
  const isManualUpi = depositMode === 'manual_upi';

  const [addressId, setAddressId] = useState<number | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrForm, setAddrForm] = useState(emptyAddress);
  const [step, setStep] = useState<Step>('form');
  const [payerUpiId, setPayerUpiId] = useState('');
  const [assignedUpi, setAssignedUpi] = useState('');
  const [gatewayId, setGatewayId] = useState<number | null>(null);
  const [clientRef, setClientRef] = useState('');
  const [reserving, setReserving] = useState(false);
  const [resultStatus, setResultStatus] = useState<'processing' | 'pending'>('processing');

  const [reserveUpi] = useMutateAction(reserveDepositUpi);
  const [reserveGateway] = useMutateAction(reserveDepositGateway);
  const [payWithPayment, payingPayment] = useMutateAction(createStoreOrderWithPayment);
  const [addOrderItem] = useMutateAction(addStoreOrderItem);

  const selectedAddress = (addresses ?? []).find(a => a.id === addressId) ?? (addresses ?? []).find(a => a.is_default) ?? null;
  const effectiveAddressId = addressId ?? selectedAddress?.id ?? null;
  const total = subtotal;
  const missingPayerUpi = isManualUpi && !payerUpiId.trim();

  if (items.length === 0 && step !== 'done') {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8 text-center text-muted-foreground">
        <p className="text-sm">Your cart is empty.</p>
        <Button className="mt-3" onClick={() => navigate('/shop/store')}>Browse Products</Button>
      </div>
    );
  }

  const saveNewAddress = async () => {
    if (!profile) return;
    if (!addrForm.fullName.trim() || !addrForm.phone.trim() || !addrForm.line1.trim() || !addrForm.city.trim() || !addrForm.state.trim() || !addrForm.pincode.trim()) {
      toast.error('Please fill all required address fields.');
      return;
    }
    try {
      const rows = await createAddr({
        playerId: profile.id,
        fullName: addrForm.fullName.trim(),
        phone: addrForm.phone.trim(),
        line1: addrForm.line1.trim(),
        line2: addrForm.line2.trim() || null,
        city: addrForm.city.trim(),
        state: addrForm.state.trim(),
        pincode: addrForm.pincode.trim(),
        isDefault: (addresses ?? []).length === 0,
      });
      const row = Array.isArray(rows) ? rows[0] : null;
      await refreshAddresses();
      if (row?.id) setAddressId(row.id);
      setShowNewAddress(false);
      setAddrForm(emptyAddress);
      toast.success('Address saved.');
    } catch {
      toast.error('Failed to save address.');
    }
  };

  const placeItems = async (orderId: number) => {
    for (const item of items) {
      await addOrderItem({
        orderId,
        productId: item.productId,
        productName: item.name,
        productImageUrl: item.imageUrl,
        unitPrice: item.price,
        quantity: item.quantity,
        lineTotal: item.price * item.quantity,
        variantId: item.variantId,
        variantName: item.variantName,
        variantOptions: item.variantOptions,
      });
    }
  };

  const shippingFields = (addr: StoreAddress | null) => ({
    shippingFullName: addr?.full_name ?? null,
    shippingPhone: addr?.phone ?? null,
    shippingLine1: addr?.line1 ?? null,
    shippingLine2: addr?.line2 ?? null,
    shippingCity: addr?.city ?? null,
    shippingState: addr?.state ?? null,
    shippingPincode: addr?.pincode ?? null,
  });

  const startCheckout = async () => {
    if (!profile) return;
    if (!effectiveAddressId) {
      toast.error('Please select or add a shipping address.');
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
      setClientRef(`ord_${profile.id}_${Date.now()}`);
      setStep('pay');
    } catch {
      toast.error('Failed to prepare payment.');
    } finally {
      setReserving(false);
    }
  };

  const confirmPayment = async () => {
    if (!profile || !effectiveAddressId) return;
    if (missingPayerUpi) {
      toast.error('Enter the UPI ID you paid from.');
      return;
    }
    try {
      const rows = await payWithPayment({
        playerId: profile.id,
        addressId: effectiveAddressId,
        subtotal,
        totalAmount: total,
        productIds: items.map(i => i.productId),
        variantIds: items.map(i => i.variantId ?? 0),
        quantities: items.map(i => i.quantity),
        clientRef,
        upiId: isManualUpi ? assignedUpi : null,
        paymentGatewayId: gatewayId,
        isManualUpi,
        payerUpiId: isManualUpi ? payerUpiId.trim() : null,
        ...shippingFields(selectedAddress),
      });
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row?.success) {
        toast.error('Payment failed. Please try again.');
        return;
      }
      await placeItems(row.id);
      clear();
      setResultStatus(row.payment_status === 'pending' ? 'pending' : 'processing');
      setStep('done');
    } catch {
      toast.error('Failed to submit payment.');
    }
  };

  if (step === 'done') {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            {resultStatus === 'pending' ? (
              <>
                <Clock3 className="h-12 w-12 text-amber-500" />
                <p className="text-lg font-semibold">Payment submitted</p>
                <p className="text-sm text-muted-foreground">Awaiting admin approval. Your order will ship once approved.</p>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                <p className="text-lg font-semibold">Order placed!</p>
                <p className="text-sm text-muted-foreground">We'll notify you as your order progresses.</p>
              </>
            )}
            <div className="mt-4 flex w-full gap-2">
              <Button variant="outline" className="flex-1" onClick={() => navigate('/shop/store')}>Continue Shopping</Button>
              <Button className="flex-1" onClick={() => navigate('/shop/orders')}>View Orders</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (step === 'pay') {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        {isManualUpi ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 p-6">
              <h2 className="text-lg font-semibold">Scan & Pay</h2>
              <div className="rounded-xl border border-border bg-white p-4">
                <QRCodeSVG value={`upi://pay?pa=${encodeURIComponent(assignedUpi)}&am=${total}&cu=INR`} size={180} />
              </div>
              <p className="text-sm font-medium">{assignedUpi}</p>
              <p className="text-center text-sm text-muted-foreground">
                Pay <span className="font-semibold">{formatCurrency(total)}</span> then enter the UPI ID you paid from.
              </p>
              <div className="w-full space-y-1.5 text-left">
                <Label>UPI ID you paid from *</Label>
                <Input value={payerUpiId} onChange={e => setPayerUpiId(e.target.value)} placeholder="e.g. yourname@upi" />
              </div>
              <Button className="w-full" onClick={confirmPayment} disabled={payingPayment || missingPayerUpi}>
                {payingPayment ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...</>) : "I've completed the payment"}
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setStep('form')} disabled={payingPayment}>Back</Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
              <h2 className="text-lg font-semibold">Checkout</h2>
              <p className="text-sm text-muted-foreground">
                Confirm to pay <span className="font-semibold">{formatCurrency(total)}</span> through the payment gateway.
              </p>
              <Button className="w-full" onClick={confirmPayment} disabled={payingPayment}>
                {payingPayment ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Confirming...</>) : "I've completed the payment"}
              </Button>
              <Button variant="ghost" className="w-full" onClick={() => setStep('form')} disabled={payingPayment}>Back</Button>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/cart')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Cart
      </Button>
      <PageHeader title="Checkout" />

      <Card className="mb-4">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <Label>Shipping Address</Label>
            <Button variant="ghost" size="sm" onClick={() => setShowNewAddress(v => !v)}>
              <Plus className="mr-1 h-3 w-3" /> New
            </Button>
          </div>
          {(addresses ?? []).map(a => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAddressId(a.id)}
              className={cn(
                'flex w-full items-start gap-2 rounded-xl border p-3 text-left text-sm',
                effectiveAddressId === a.id ? 'border-primary bg-primary/5' : 'border-border',
              )}
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="font-medium">{a.full_name} · {a.phone}</p>
                <p className="text-xs text-muted-foreground">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}</p>
              </div>
            </button>
          ))}
          {showNewAddress && (
            <div className="space-y-2 rounded-xl border border-border p-3">
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Full name" value={addrForm.fullName} onChange={e => setAddrForm({ ...addrForm, fullName: e.target.value })} />
                <Input placeholder="Phone" value={addrForm.phone} onChange={e => setAddrForm({ ...addrForm, phone: e.target.value })} />
              </div>
              <Input placeholder="Address line 1" value={addrForm.line1} onChange={e => setAddrForm({ ...addrForm, line1: e.target.value })} />
              <Input placeholder="Address line 2 (optional)" value={addrForm.line2} onChange={e => setAddrForm({ ...addrForm, line2: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="City" value={addrForm.city} onChange={e => setAddrForm({ ...addrForm, city: e.target.value })} />
                <Input placeholder="State" value={addrForm.state} onChange={e => setAddrForm({ ...addrForm, state: e.target.value })} />
                <Input placeholder="Pincode" value={addrForm.pincode} onChange={e => setAddrForm({ ...addrForm, pincode: e.target.value })} />
              </div>
              <Button size="sm" onClick={saveNewAddress} disabled={creatingAddr}>Save Address</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="space-y-2 p-5">
          <Label>Payment Method</Label>
          <div className="rounded-xl border border-primary bg-primary/5 p-3 text-left">
            <div className="flex items-center gap-2 text-sm font-medium">
              <WalletIcon className="h-4 w-4 text-primary" /> UPI / Payment
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Pay {formatCurrency(total)}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="flex items-center justify-between p-4">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="text-lg font-bold">{formatCurrency(total)}</p>
        </CardContent>
      </Card>

      <Button className="w-full" onClick={startCheckout} disabled={reserving}>
        {reserving ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...</>) : 'Place Order'}
      </Button>
    </div>
  );
}
