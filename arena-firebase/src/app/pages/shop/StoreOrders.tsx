import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction } from '@arena/firebase-data';
import loadMyStoreOrders from '@/actions/loadMyStoreOrders';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import { ArrowLeft, Package } from 'lucide-react';
import type { StoreOrder } from '@/app/lib/types';

export default function StoreOrders() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [orders, loading]: [StoreOrder[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyStoreOrders,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/store')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back
      </Button>
      <PageHeader title="My Orders" description="Track your store order history." />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {(orders ?? []).map(o => (
          <Card key={o.id}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Order #{o.id}</p>
                <StatusBadge status={o.status} />
              </div>
              <p className="text-xs text-muted-foreground">{formatDateTime(o.created_at)}</p>
              <div className="mt-2 space-y-1">
                {(o.items ?? []).map(item => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">
                      {item.productName}
                      {item.variantName ? ` (${item.variantName}${item.variantOptions ? ` · ${item.variantOptions}` : ''})` : ''} x{item.quantity}
                    </span>
                    <span>{formatCurrency(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              {o.tracking_number && (
                <p className="mt-2 text-xs text-muted-foreground">Tracking: {o.tracking_number}</p>
              )}
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                <p className="text-xs text-muted-foreground">Total</p>
                <p className="text-sm font-bold">{formatCurrency(o.total_amount)}</p>
              </div>
            </CardContent>
          </Card>
        ))}
        {!loading && (orders ?? []).length === 0 && (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Package className="h-10 w-10" />
            <p className="text-sm">No orders yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
