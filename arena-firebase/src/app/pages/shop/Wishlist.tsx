import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMyWishlist from '@/actions/loadMyWishlist';
import removeFromWishlist from '@/actions/removeFromWishlist';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useCart } from '@/app/lib/CartContext';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/app/lib/format';
import { ArrowLeft, Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { WishlistProduct } from '@/app/lib/types';

export default function Wishlist() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { addItem } = useCart();

  const [wishlist, loading, , refresh]: [WishlistProduct[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyWishlist,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [removeWishlist] = useMutateAction(removeFromWishlist);

  const handleRemove = async (productId: number) => {
    if (!profile) return;
    try {
      await removeWishlist({ playerId: profile.id, productId });
      await refresh();
      toast.success('Removed from wishlist.');
    } catch {
      toast.error('Failed to remove item.');
    }
  };

  const isOutOfStock = (p: WishlistProduct) => {
    const hasVariants = (p.variants ?? []).length > 0;
    return hasVariants ? (p.variants ?? []).every(v => v.stock_quantity <= 0) : p.out_of_stock;
  };

  const handleAddToCart = (p: WishlistProduct) => {
    const hasVariants = (p.variants ?? []).length > 0;
    if (hasVariants) {
      navigate(`/shop/store/${p.id}`);
      return;
    }
    if (isOutOfStock(p)) {
      toast.error('This product is out of stock.');
      return;
    }
    addItem({
      productId: p.id,
      variantId: null,
      variantName: null,
      variantOptions: null,
      name: p.name,
      imageUrl: p.image_url,
      price: Number(p.price),
      quantity: 1,
      maxQuantity: p.stock_quantity,
    });
    toast.success('Added to cart.');
  };

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/store')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Store
      </Button>
      <PageHeader title="Wishlist" description="Products you saved for later." />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {(wishlist ?? []).map(p => (
          <Card key={p.wishlist_id}>
            <CardContent className="flex items-center gap-3 p-4">
              <button className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-muted" onClick={() => navigate(`/shop/store/${p.id}`)}>
                <img src={p.image_url ?? '/assets/images/default.svg'} alt={p.name} className="h-full w-full object-cover" />
              </button>
              <div className="min-w-0 flex-1">
                <button className="truncate text-left text-sm font-medium hover:underline" onClick={() => navigate(`/shop/store/${p.id}`)}>
                  {p.name}
                </button>
                <p className="text-sm text-muted-foreground">
                  {(p.variants ?? []).length > 0 ? `From ${formatCurrency(Math.min(...p.variants!.map(v => Number(v.price))))}` : formatCurrency(p.price)}
                </p>
                {isOutOfStock(p) && <p className="text-xs text-red-500">Out of stock</p>}
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => handleAddToCart(p)}>
                  <ShoppingCart className="mr-1 h-3.5 w-3.5" /> Add
                </Button>
                <Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleRemove(p.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {!loading && (wishlist ?? []).length === 0 && (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
            <Heart className="h-10 w-10" />
            <p className="text-sm">No saved products yet.</p>
            <Button className="mt-2" onClick={() => navigate('/shop/store')}>Browse Products</Button>
          </div>
        )}
      </div>
    </div>
  );
}
