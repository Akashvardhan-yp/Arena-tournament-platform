import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreCategories from '@/actions/loadStoreCategories';
import loadStoreProducts from '@/actions/loadStoreProducts';
import loadMyWishlistProductIds from '@/actions/loadMyWishlistProductIds';
import addToWishlist from '@/actions/addToWishlist';
import removeFromWishlist from '@/actions/removeFromWishlist';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import ShopTabs from '@/app/components/shop/ShopTabs';
import ProductCard from '@/app/components/shop/ProductCard';
import { useCart } from '@/app/lib/CartContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ShoppingCart, Package, ListOrdered, Heart } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreCategory, StoreProduct } from '@/app/lib/types';

export default function ShopStore() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { totalQuantity } = useCart();
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [categories]: [StoreCategory[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadStoreCategories, [], {});
  const [products, loading]: [StoreProduct[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadStoreProducts,
    [],
    { categoryId, onlyActive: true },
  );

  const [wishlistIds, , , refreshWishlist]: [{ product_id: number }[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyWishlistProductIds,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [addWishlist] = useMutateAction(addToWishlist);
  const [removeWishlist] = useMutateAction(removeFromWishlist);
  const wishlistSet = new Set((wishlistIds ?? []).map(w => w.product_id));

  const toggleWishlist = async (productId: number) => {
    if (!profile) {
      toast.error('Please sign in to use the wishlist.');
      return;
    }
    try {
      if (wishlistSet.has(productId)) {
        await removeWishlist({ playerId: profile.id, productId });
      } else {
        await addWishlist({ playerId: profile.id, productId });
      }
      await refreshWishlist();
    } catch {
      toast.error('Failed to update wishlist.');
    }
  };

  const activeCategories = (categories ?? []).filter(c => c.is_active);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader
        title="Shop"
        description="Browse products and check out with your wallet."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/shop/wishlist')}>
              <Heart className="mr-2 h-4 w-4" /> Wishlist
            </Button>
            <Button variant="outline" onClick={() => navigate('/shop/orders')}>
              <ListOrdered className="mr-2 h-4 w-4" /> Orders
            </Button>
            <Button variant="outline" onClick={() => navigate('/shop/cart')} className="relative">
              <ShoppingCart className="mr-2 h-4 w-4" /> Cart
              {totalQuantity > 0 && (
                <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {totalQuantity}
                </span>
              )}
            </Button>
          </div>
        }
      />
      <ShopTabs />

      <div className="mt-6 flex gap-3 overflow-x-auto pb-2">
        <button
          onClick={() => setCategoryId(null)}
          className={cn(
            'shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors',
            categoryId === null ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground',
          )}
        >
          All
        </button>
        {activeCategories.map(c => (
          <button
            key={c.id}
            onClick={() => setCategoryId(c.id)}
            className={cn(
              'shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors',
              categoryId === c.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground',
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {loading &&
          Array.from({ length: 8 }).map((_, i) => <Card key={i} className="h-64 animate-pulse rounded-2xl bg-muted/40" />)}
        {(products ?? []).map(p => (
          <ProductCard
            key={p.id}
            product={p}
            onClick={() => navigate(`/shop/store/${p.id}`)}
            isWishlisted={wishlistSet.has(p.id)}
            onToggleWishlist={() => toggleWishlist(p.id)}
          />
        ))}
        {!loading && (products ?? []).length === 0 && (
          <div className="col-span-full flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Package className="h-10 w-10" />
            <p className="text-sm">No products in this category yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
