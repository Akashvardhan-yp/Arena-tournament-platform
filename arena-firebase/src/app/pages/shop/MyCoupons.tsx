import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction } from '@arena/firebase-data';
import loadMyCouponOrders from '@/actions/loadMyCouponOrders';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import { ArrowLeft, Ticket, Copy } from 'lucide-react';
import { toast } from 'sonner';
import type { CouponOrder } from '@/app/lib/types';

export default function MyCoupons() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [orders, loading]: [CouponOrder[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyCouponOrders,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    toast.success('Redeem code copied.');
  };

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/coupons')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back
      </Button>
      <PageHeader title="My Coupons" description="Track your coupon orders and redeem codes." />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {(orders ?? []).map(o => (
          <Card key={o.id}>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                <img src={o.brand_logo_url ?? '/assets/images/default.svg'} alt={o.brand_name} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{o.brand_name} · {formatCurrency(o.face_amount)}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(o.created_at)} · Paid {formatCurrency(o.amount_charged)}</p>
                {o.status === 'delivered' && o.redeem_code && (
                  <button
                    type="button"
                    onClick={() => copyCode(o.redeem_code!)}
                    className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-mono font-medium text-emerald-700"
                  >
                    {o.redeem_code} <Copy className="h-3 w-3" />
                  </button>
                )}
              </div>
              <StatusBadge status={o.status} />
            </CardContent>
          </Card>
        ))}
        {!loading && (orders ?? []).length === 0 && (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Ticket className="h-10 w-10" />
            <p className="text-sm">No coupon orders yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
