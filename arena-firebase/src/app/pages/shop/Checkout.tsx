import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMyAddresses from '@/actions/loadMyAddresses';
import createAddress from '@/actions/createAddress';
import loadWalletBalance from '@/actions/loadWalletBalance';
import createStoreOrder from '@/actions/createStoreOrder';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useCart } from '@/app/lib/CartContext';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/app/lib/format';
import { ArrowLeft, CheckCircle2, Loader2, MapPin, Plus, Wallet as WalletIcon, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreAddress } from '@/app/lib/types';

const emptyAddress = { fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };

export default function Checkout() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { items, subtotal, clear } = useCart();

  const [addresses, addressLoading, , refreshAddresses]: [StoreAddress[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyAddresses,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [walletRows, walletLoading, walletError, refreshWallet] = useLoadAction(
    loadWalletBalance,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [createAddr, creatingAddr] = useMutateAction(createAddress);
  const [placeOrder, placingOrder, orderError] = useMutateAction(createStoreOrder);

  const [addressId, setAddressId] = useState<number | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrForm, setAddrForm] = useState(emptyAddress);
  const [orderId, setOrderId] = useState<number | null>(null);

  const selectedAddress = (addresses ?? []).find(a => a.id === addressId) ?? (addresses ?? []).find(a => a.is_default) ?? null;
  const effectiveAddressId = addressId ?? selectedAddress?.id ?? null;
  const wallet = (walletRows as any[] | undefined)?.[0];
  const spendableBalance = Number(wallet?.spendable_balance ?? ((wallet?.deposit_balance ?? 0) + (wallet?.winnings_balance ?? 0)));
  const walletEnabled = wallet?.live_money_enabled === true;
  const canAfford = spendableBalance >= subtotal && subtotal > 0;
  const canSubmit = !!profile && !!effectiveAddressId && walletEnabled && canAfford && !walletLoading && !placingOrder;

  if (items.length === 0 && orderId === null) {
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
      const result: any = await createAddr({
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
      await refreshAddresses();
      if (result?.id) setAddressId(Number(result.id));
      setShowNewAddress(false);
      setAddrForm(emptyAddress);
      toast.success('Address saved.');
    } catch (error: any) {
      toast.error(error?.message || 'Failed to save address.');
    }
  };

  const confirmOrder = async () => {
    if (!profile || !effectiveAddressId) {
      toast.error('Please select or add a shipping address.');
      return;
    }
    if (!walletEnabled) {
      toast.error('Wallet checkout is temporarily unavailable pending payment authorization.');
      return;
    }
    if (!canAfford) {
      toast.error('Your spendable wallet balance is insufficient. Add funds to your wallet first.');
      return;
    }
    try {
      const result: any = await placeOrder({
        addressId: effectiveAddressId,
        items: items.map(item => ({
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      });
      if (!result?.success || !result?.order_id) {
        throw new Error('The server did not confirm your store order.');
      }
      setOrderId(Number(result.order_id));
      clear();
      await refreshWallet();
      toast.success('Order placed using your wallet.');
    } catch (error: any) {
      toast.error(error?.message || orderError?.message || 'Could not place your order. Your wallet was not charged unless the server confirmed the order.');
    }
  };

  if (orderId !== null) {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            <p className="text-lg font-semibold">Order placed!</p>
            <p className="text-sm text-muted-foreground">Order #{orderId} has been created. The order total was charged atomically from your spendable wallet balance.</p>
            <div className="mt-4 flex w-full gap-2">
              <Button variant="outline" className="flex-1" onClick={() => navigate('/shop/store')}>Continue Shopping</Button>
              <Button className="flex-1" onClick={() => navigate('/shop/orders')}>View Orders</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/cart')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Cart
      </Button>
      <PageHeader title="Secure wallet checkout" description="Your shipping address, stock, prices and wallet debit are checked together by the Arena League server." />

      <Card className="mb-4 rounded-2xl">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <Label>Shipping Address</Label>
            <Button variant="ghost" size="sm" onClick={() => setShowNewAddress(v => !v)}>
              <Plus className="mr-1 h-3 w-3" /> New
            </Button>
          </div>
          {addressLoading ? <p className="text-sm text-muted-foreground">Loading saved addresses…</p> : null}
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
          {!addressLoading && (addresses ?? []).length === 0 && !showNewAddress
            ? <p className="text-sm text-muted-foreground">Add a shipping address to continue.</p>
            : null}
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

      <Card className="mb-4 rounded-2xl">
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <WalletIcon className="h-4 w-4 text-primary" />
            <Label>Pay from Arena League wallet</Label>
          </div>
          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-xs text-muted-foreground">Spendable funds (deposit + winnings)</p>
              <p className="text-lg font-semibold">{walletLoading ? 'Loading…' : formatCurrency(spendableBalance)}</p>
            </div>
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="text-xs text-muted-foreground">Bonuses are not used for shop orders. The server confirms stock and price, then creates the order and debits the wallet in one database transaction.</p>
          {!walletEnabled && !walletLoading && (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Wallet purchases are currently unavailable while payment authorization is pending. Free app features remain available.
            </p>
          )}
          {walletEnabled && !canAfford && !walletLoading && (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              Add funds to your wallet first. No payment is taken directly from this checkout page.
            </p>
          )}
          {walletError ? <p role="alert" className="text-xs text-red-600">{walletError.message}</p> : null}
        </CardContent>
      </Card>

      <Card className="mb-4 rounded-2xl">
        <CardContent className="flex items-center justify-between p-4">
          <p className="text-sm text-muted-foreground">Order total</p>
          <p className="text-lg font-bold">{formatCurrency(subtotal)}</p>
        </CardContent>
      </Card>

      <Button className="w-full" onClick={confirmOrder} disabled={!canSubmit || creatingAddr}>
        {placingOrder ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Placing securely…</> : 'Place order using wallet'}
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">No direct UPI or gateway charge is initiated from this screen.</p>
    </div>
  );
}
