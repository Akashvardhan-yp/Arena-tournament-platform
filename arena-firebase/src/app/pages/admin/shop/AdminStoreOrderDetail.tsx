import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreOrderById from '@/actions/loadStoreOrderById';
import updateStoreOrderStatus from '@/actions/updateStoreOrderStatus';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import { ArrowLeft, CreditCard, MapPin, Package, User } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreOrder, StoreOrderStatus } from '@/app/lib/types';

const nextStatus: Partial<Record<StoreOrderStatus, StoreOrderStatus>> = {
  processing: 'shipped',
  shipped: 'delivered',
};

export default function AdminStoreOrderDetail() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [rows, loading, , refresh]: [StoreOrder[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadStoreOrderById,
    [],
    { id: orderId },
  );
  const order = rows?.[0] ?? null;
  const [updateStatus, updating] = useMutateAction(updateStoreOrderStatus);
  const [tracking, setTracking] = useState('');

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        <Button variant="ghost" onClick={() => navigate('/admin/store-orders')} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        <p className="text-sm text-muted-foreground">Order not found.</p>
      </div>
    );
  }

  const handleAdvance = async () => {
    const next = nextStatus[order.status];
    if (!next) return;
    try {
      await updateStatus({ id: order.id, status: next, trackingNumber: tracking || null });
      toast.success(`Order marked as ${next}.`);
      refresh();
    } catch {
      toast.error('Failed to update order.');
    }
  };

  const handleCancel = async () => {
    try {
      await updateStatus({ id: order.id, status: 'cancelled', trackingNumber: null });
      toast.success('Order cancelled.');
      refresh();
    } catch {
      toast.error('Failed to cancel order.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/admin/store-orders')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Orders
      </Button>
      <PageHeader
        title={`Order #${order.id}`}
        description={formatDateTime(order.created_at)}
        action={<StatusBadge status={order.status} className="text-sm" />}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <User className="h-4 w-4 text-muted-foreground" /> Customer
            </div>
            <p className="text-sm">{order.username}</p>
            <p className="text-xs text-muted-foreground">{order.user_email}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="h-4 w-4 text-muted-foreground" /> Payment
            </div>
            <p className="text-sm capitalize">{order.payment_method}</p>
            <p className="text-xs text-muted-foreground">Client ref: {order.client_ref ?? '—'}</p>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-muted-foreground" /> Shipping Address
            </div>
            <p className="text-sm font-medium">{order.shipping_full_name} · {order.shipping_phone}</p>
            <p className="text-xs text-muted-foreground">
              {order.shipping_line1}{order.shipping_line2 ? `, ${order.shipping_line2}` : ''}, {order.shipping_city}, {order.shipping_state} - {order.shipping_pincode}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Package className="h-4 w-4 text-muted-foreground" /> Items
          </div>
          <div className="space-y-2">
            {order.items.map(item => (
              <div key={item.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <img src={item.productImageUrl ?? '/assets/images/default.svg'} alt={item.productName} className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.productName}</p>
                  {item.variantName && (
                    <p className="text-xs text-muted-foreground">
                      {item.variantName}
                      {item.variantOptions ? ` · ${item.variantOptions}` : ''}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">{formatCurrency(item.unitPrice)} × {item.quantity}</p>
                </div>
                <p className="shrink-0 text-sm font-semibold">{formatCurrency(item.lineTotal)}</p>
              </div>
            ))}
          </div>

          <Separator />

          <div className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-base font-bold">
              <span>Total</span>
              <span>{formatCurrency(order.total_amount)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {order.status !== 'delivered' && order.status !== 'cancelled' && (
        <Card className="mt-4">
          <CardContent className="space-y-3 p-4">
            <Label>Tracking Number</Label>
            <Input placeholder="Tracking number" defaultValue={order.tracking_number ?? ''} onChange={e => setTracking(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {nextStatus[order.status] && (
                <Button onClick={handleAdvance} disabled={updating}>
                  Mark as {nextStatus[order.status]}
                </Button>
              )}
              <Button variant="outline" className="text-red-500" onClick={handleCancel} disabled={updating}>
                Cancel Order
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      {order.tracking_number && <p className="mt-2 text-xs text-muted-foreground">Tracking: {order.tracking_number}</p>}
    </div>
  );
}
