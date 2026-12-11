import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreProductById from '@/actions/loadStoreProductById';
import loadMyWishlistProductIds from '@/actions/loadMyWishlistProductIds';
import addToWishlist from '@/actions/addToWishlist';
import removeFromWishlist from '@/actions/removeFromWishlist';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useCart } from '@/app/lib/CartContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from '@/app/lib/format';
import { cn } from '@/lib/utils';
import { ArrowLeft, Minus, Plus, Star, ShoppingCart, Heart } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreProduct } from '@/app/lib/types';

export default function ProductDetail() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);
  const [variantId, setVariantId] = useState<number | null>(null);

  const [rows, loading]: [StoreProduct[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadStoreProductById, [], { id: productId });
  const product = rows?.[0] ?? null;

  const [wishlistIds, , , refreshWishlist]: [{ product_id: number }[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyWishlistProductIds,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const [addWishlist, addingWishlist] = useMutateAction(addToWishlist);
  const [removeWishlist, removingWishlist] = useMutateAction(removeFromWishlist);
  const isWishlisted = (wishlistIds ?? []).some(w => w.product_id === product?.id);

  const variants = useMemo(() => product?.variants ?? [], [product]);
  const hasVariants = variants.length > 0;
  const selectedVariant = hasVariants ? variants.find(v => v.id === variantId) ?? variants[0] : null;

  useEffect(() => {
    setVariantId(null);
    setQty(1);
  }, [productId]);

  useEffect(() => {
    if (hasVariants && variantId === null) {
      setVariantId(variants[0].id);
    }
  }, [hasVariants, variants, variantId]);

  useEffect(() => {
    setQty(1);
  }, [variantId]);

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-lg p-4 md:p-8">
        <Button variant="ghost" onClick={() => navigate('/shop/store')} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
        <p className="text-sm text-muted-foreground">Product not found.</p>
      </div>
    );
  }

  const effectivePrice = selectedVariant ? Number(selectedVariant.price) : Number(product.price);
  const effectiveStock = selectedVariant ? selectedVariant.stock_quantity : product.stock_quantity;
  const outOfStock = hasVariants ? effectiveStock <= 0 : product.out_of_stock;

  const toggleWishlist = async () => {
    if (!profile) {
      toast.error('Please sign in to use the wishlist.');
      return;
    }
    try {
      if (isWishlisted) {
        await removeWishlist({ playerId: profile.id, productId: product.id });
      } else {
        await addWishlist({ playerId: profile.id, productId: product.id });
      }
      await refreshWishlist();
    } catch {
      toast.error('Failed to update wishlist.');
    }
  };

  const handleAdd = () => {
    if (outOfStock) return;
    if (hasVariants && !selectedVariant) {
      toast.error('Please select an option.');
      return;
    }
    addItem({
      productId: product.id,
      variantId: selectedVariant ? selectedVariant.id : null,
      variantName: selectedVariant ? selectedVariant.name : null,
      variantOptions: selectedVariant ? selectedVariant.options : null,
      name: product.name,
      imageUrl: product.image_url,
      price: effectivePrice,
      quantity: qty,
      maxQuantity: effectiveStock,
    });
    toast.success('Added to cart.');
  };

  const handleBuyNow = () => {
    handleAdd();
    navigate('/shop/cart');
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <Button variant="ghost" onClick={() => navigate('/shop/store')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back
      </Button>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
          <img src={product.image_url ?? '/assets/images/default.svg'} alt={product.name} className="h-full w-full object-cover" />
          <Button
            variant="secondary"
            size="icon"
            className="absolute right-2 top-2 rounded-full shadow"
            onClick={toggleWishlist}
            disabled={addingWishlist || removingWishlist}
          >
            <Heart className={cn('h-4 w-4', isWishlisted ? 'fill-red-500 text-red-500' : 'text-muted-foreground')} />
          </Button>
        </div>
        <div className="space-y-4">
          <div>
            {product.category_name && <p className="text-xs uppercase tracking-wide text-muted-foreground">{product.category_name}</p>}
            <h1 className="text-2xl font-bold">{product.name}</h1>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex items-center gap-1 text-sm text-muted-foreground">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {Number(product.rating).toFixed(1)}
              </div>
              {product.is_best_seller && <Badge className="bg-amber-500 text-white hover:bg-amber-500">Bestseller</Badge>}
              {product.is_new_arrival && <Badge className="bg-blue-500 text-white hover:bg-blue-500">New</Badge>}
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold">{formatCurrency(effectivePrice)}</p>
            {!hasVariants && product.original_price && Number(product.original_price) > Number(product.price) && (
              <p className="text-sm text-muted-foreground line-through">{formatCurrency(product.original_price)}</p>
            )}
            {!hasVariants && product.discount_percent > 0 && <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600">{product.discount_percent}% off</Badge>}
          </div>
          {product.description && <p className="text-sm text-muted-foreground">{product.description}</p>}

          {hasVariants && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Options</p>
              <div className="flex flex-wrap gap-2">
                {variants.map(v => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantId(v.id)}
                    disabled={v.stock_quantity <= 0}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                      variantId === v.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground',
                      v.stock_quantity <= 0 && 'cursor-not-allowed opacity-50 line-through',
                    )}
                  >
                    {v.name}
                    {v.options ? ` · ${v.options}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {outOfStock ? (
            <Badge variant="outline" className="border-red-500/30 bg-red-500/10 text-red-600">Out of stock</Badge>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <Button variant="outline" size="icon" onClick={() => setQty(q => Math.max(1, q - 1))} disabled={qty <= 1}>
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-8 text-center text-sm font-medium">{qty}</span>
                <Button variant="outline" size="icon" onClick={() => setQty(q => Math.min(effectiveStock, q + 1))}>
                  <Plus className="h-4 w-4" />
                </Button>
                <span className="text-xs text-muted-foreground">{effectiveStock} in stock</span>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={handleAdd}>
                  <ShoppingCart className="mr-2 h-4 w-4" /> Add to Cart
                </Button>
                <Button className="flex-1" onClick={handleBuyNow}>
                  Buy Now
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
