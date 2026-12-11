import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllStoreOrders from '@/actions/loadAllStoreOrders';
import updateStoreOrderStatus from '@/actions/updateStoreOrderStatus';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import { Eye } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreOrder, StoreOrderStatus } from '@/app/lib/types';

const nextStatus: Partial<Record<StoreOrderStatus, StoreOrderStatus>> = {
  processing: 'shipped',
  shipped: 'delivered',
};

export default function AdminStoreOrders() {
  const navigate = useNavigate();
  const [orders, loading, , refresh]: [StoreOrder[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllStoreOrders,
    [],
    {},
  );
  const [updateStatus] = useMutateAction(updateStoreOrderStatus);
  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, string>>({});

  const handleAdvance = async (o: StoreOrder) => {
    const next = nextStatus[o.status];
    if (!next) return;
    try {
      await updateStatus({ id: o.id, status: next, trackingNumber: trackingDrafts[o.id] || null });
      toast.success(`Order marked as ${next}.`);
      refresh();
    } catch {
      toast.error('Failed to update order.');
    }
  };

  const handleCancel = async (o: StoreOrder) => {
    try {
      await updateStatus({ id: o.id, status: 'cancelled', trackingNumber: null });
      toast.success('Order cancelled.');
      refresh();
    } catch {
      toast.error('Failed to cancel order.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="Store Orders" description="Track and progress merchandise orders." />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {(orders ?? []).map(o => (
          <Card key={o.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">Order #{o.id} · {formatCurrency(o.total_amount)}</p>
                  <p className="text-xs text-muted-foreground">{o.username} ({o.user_email}) · {formatDateTime(o.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={o.status} />
                  <Button size="sm" variant="outline" onClick={() => navigate(`/admin/store-orders/${o.id}`)}>
                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Details
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                {o.items.slice(0, 3).map(item => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">
                      {item.productName}
                      {item.variantName ? ` (${item.variantName}${item.variantOptions ? ` · ${item.variantOptions}` : ''})` : ''} × {item.quantity}
                    </span>
                    <span className="shrink-0 text-muted-foreground">{formatCurrency(item.lineTotal)}</span>
                  </div>
                ))}
                {o.items.length > 3 && <p className="text-xs text-muted-foreground">+{o.items.length - 3} more item(s)</p>}
              </div>

              {o.status !== 'delivered' && o.status !== 'cancelled' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Input
                    placeholder="Tracking number"
                    defaultValue={o.tracking_number ?? ''}
                    className="max-w-[200px]"
                    onChange={e => setTrackingDrafts(prev => ({ ...prev, [o.id]: e.target.value }))}
                  />
                  {nextStatus[o.status] && (
                    <Button size="sm" onClick={() => handleAdvance(o)}>
                      Mark as {nextStatus[o.status]}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="text-red-500" onClick={() => handleCancel(o)}>
                    Cancel Order
                  </Button>
                </div>
              )}
              {o.tracking_number && <p className="text-xs text-muted-foreground">Tracking: {o.tracking_number}</p>}
            </CardContent>
          </Card>
        ))}
        {!loading && (orders ?? []).length === 0 && <p className="text-sm text-muted-foreground">No store orders yet.</p>}
      </div>
    </div>
  );
}
