import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllCouponOrders from '@/actions/loadAllCouponOrders';
import fulfillCouponOrder from '@/actions/fulfillCouponOrder';
import markCouponOrderFailed from '@/actions/markCouponOrderFailed';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import { toast } from 'sonner';
import type { CouponOrder } from '@/app/lib/types';

export default function AdminCouponOrders() {
  const [orders, loading, , refresh]: [CouponOrder[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllCouponOrders,
    [],
    {},
  );
  const [fulfill, fulfilling] = useMutateAction(fulfillCouponOrder);
  const [markFailed] = useMutateAction(markCouponOrderFailed);

  const [target, setTarget] = useState<CouponOrder | null>(null);
  const [redeemCode, setRedeemCode] = useState('');

  const handleFulfill = async () => {
    if (!target) return;
    if (!redeemCode.trim()) {
      toast.error('Enter the redeem code to deliver.');
      return;
    }
    try {
      await fulfill({ id: target.id, redeemCode: redeemCode.trim() });
      toast.success('Coupon delivered to player.');
      setTarget(null);
      setRedeemCode('');
      refresh();
    } catch {
      toast.error('Failed to fulfill order.');
    }
  };

  const handleFail = async (o: CouponOrder) => {
    try {
      await markFailed({ id: o.id });
      toast.success('Order marked as failed and player notified.');
      refresh();
    } catch {
      toast.error('Failed to update order.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="Coupon Orders" description="Fulfill pending coupon orders with a redeem code." />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {(orders ?? []).map(o => (
          <Card key={o.id}>
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                <img src={o.brand_logo_url ?? '/assets/images/default.svg'} alt={o.brand_name} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-[200px] flex-1">
                <p className="text-sm font-semibold">{o.brand_name} · {formatCurrency(o.face_amount)}</p>
                <p className="text-xs text-muted-foreground">{o.username} ({o.user_email}) · {formatDateTime(o.created_at)}</p>
                <p className="text-xs text-muted-foreground">Deliver to: {o.delivery_email}</p>
                {o.redeem_code && <p className="text-xs font-mono text-emerald-600">Code: {o.redeem_code}</p>}
              </div>
              <StatusBadge status={o.status} />
              {o.status === 'processing' && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { setTarget(o); setRedeemCode(''); }}>
                    Fulfill
                  </Button>
                  <Button size="sm" variant="outline" className="text-red-500" onClick={() => handleFail(o)}>
                    Mark Failed
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
        {!loading && (orders ?? []).length === 0 && <p className="text-sm text-muted-foreground">No coupon orders yet.</p>}
      </div>

      <Dialog open={!!target} onOpenChange={o => !o && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Fulfill {target?.brand_name} Coupon</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Deliver to: {target?.delivery_email}</p>
            <div className="space-y-1.5">
              <Label>Redeem Code</Label>
              <Input value={redeemCode} onChange={e => setRedeemCode(e.target.value)} placeholder="e.g. XXXX-XXXX-XXXX" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleFulfill} disabled={fulfilling}>Deliver Coupon</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
