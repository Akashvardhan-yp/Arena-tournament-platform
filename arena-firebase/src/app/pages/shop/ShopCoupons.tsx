import { useNavigate } from 'react-router-dom';
import { useLoadAction } from '@arena/firebase-data';
import loadCouponBrands from '@/actions/loadCouponBrands';
import PageHeader from '@/app/components/PageHeader';
import ShopTabs from '@/app/components/shop/ShopTabs';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { CouponBrand } from '@/app/lib/types';
import { Ticket, History } from 'lucide-react';

export default function ShopCoupons() {
  const navigate = useNavigate();
  const [brands, loading]: [CouponBrand[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadCouponBrands, [], {});

  const visible = (brands ?? []).filter(b => b.is_active);

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Shop"
        description="Grab discounted brand coupons or shop products with your wallet."
        action={
          <Button variant="outline" onClick={() => navigate('/shop/my-coupons')}>
            <History className="mr-2 h-4 w-4" /> My Coupons
          </Button>
        }
      />
      <ShopTabs />

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {loading &&
          Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="h-36 animate-pulse rounded-2xl bg-muted/40" />
          ))}
        {visible.map(brand => (
          <Card
            key={brand.id}
            className="cursor-pointer overflow-hidden rounded-2xl transition-shadow hover:shadow-md"
            onClick={() => brand.in_stock && navigate(`/shop/coupons/${brand.id}`)}
          >
            <CardContent className="flex flex-col items-center gap-3 p-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl bg-muted">
                <img src={brand.logo_url ?? '/assets/images/default.svg'} alt={brand.name} className="h-full w-full object-cover" />
              </div>
              <div>
                <p className="text-sm font-semibold">{brand.name}</p>
                <Badge variant="outline" className="mt-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600">
                  {brand.discount_percent}% off
                </Badge>
              </div>
              {!brand.in_stock && (
                <Badge variant="outline" className="border-red-500/30 bg-red-500/10 text-red-600">
                  Out of stock
                </Badge>
              )}
            </CardContent>
          </Card>
        ))}
        {!loading && visible.length === 0 && (
          <div className="col-span-full flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Ticket className="h-10 w-10" />
            <p className="text-sm">No coupon brands available right now.</p>
          </div>
        )}
      </div>
    </div>
  );
}
